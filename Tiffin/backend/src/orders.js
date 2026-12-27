const { distance, isOpen } = require("./catalog"),
  crypto = require("crypto");
module.exports = ({
  db,
  E,
  get,
  post,
  patch,
  del,
  roles,
  tx,
  str,
  z,
  check,
  notify,
  payments,
}) => {
  const [C, O, D, A] = roles,
    qty = z.int().min(1).max(20);
  const include = {
    cartItem: {
      include: {
        item: {
          include: {
            restaurant: {
              include: {
                hours: true,
                owner: { include: { user: { select: { state: true } } } },
              },
            },
          },
        },
        option: true,
      },
    },
  };
  const cart = (t, userId) => t.cart.findUnique({ where: { userId }, include });
  get("/cart", [C], async (u) => (await cart(db, u.id)) || { cartItem: [] });
  post("/cart/items", [C], (u, b) =>
    tx(async (t) => {
      const item = await t.menuItem.findFirstOrThrow({
        where: {
          id: str.parse(b.itemId),
          available: true,
          archived: false,
          restaurant: { approved: true },
        },
        include: { option: true },
      });
      const userId = u.id,
        c = await t.cart.upsert({
          where: { userId },
          create: { userId },
          update: { code: "" },
          include,
        });
      const cartId = c.id,
        optionId = b.optionId ? str.parse(b.optionId) : null;
      check(
        !optionId || item.option.some((o) => o.id === optionId && o.active),
      );
      if (
        c.cartItem.length &&
        c.cartItem[0].item.restaurantId !== item.restaurantId
      ) {
        check(b.replace === true, "Replace cart?", 409);
        await t.cartItem.deleteMany({ where: { cartId } });
      }
      const old = c.cartItem.find(
          (i) => i.itemId === item.id && i.optionId === optionId,
        ),
        count = qty.parse((old?.qty || 0) + qty.parse(b.qty ?? 1));
      return old
        ? t.cartItem.update({ where: { id: old.id }, data: { qty: count } })
        : t.cartItem.create({
            data: { cartId, itemId: item.id, optionId, qty: count },
          });
    }),
  );
  patch("/cart/items/:id", [C], (u, b, id) =>
    db.cartItem.update({
      where: { id, cart: { userId: u.id } },
      data: z
        .object({ qty, note: z.string().max(250) })
        .partial()
        .parse(b),
    }),
  );
  del("/cart/items/:id", [C], (u, b, id) =>
    db.cartItem.delete({ where: { id, cart: { userId: u.id } } }),
  );
  const clear = (t, userId) =>
    t.cart.update({
      where: { userId },
      data: { code: "", cartItem: { deleteMany: {} } },
    });
  del("/cart", [C], (u) => clear(db, u.id));
  const percent = (a, p) => Math.floor((a * p + 50) / 100);
  async function quote(t, userId, addressId, override) {
    const c = await cart(t, userId);
    check(c?.cartItem.length, "Cart empty", 400);
    const r = c.cartItem[0].item.restaurant;
    check(
      r.approved && isOpen(r) && r.owner.user.state === "ACTIVE",
      "Restaurant closed",
      409,
    );
    const items = c.cartItem.map(({ item, option, qty, note }) => {
      check(
        item.restaurantId === r.id &&
          item.available &&
          !item.archived &&
          (!option || (option.active && option.itemId === item.id)),
        "Remove unavailable items",
        409,
      );
      return {
        itemId: item.id,
        optionId: option?.id,
        qty,
        note,
        name: item.name + (option ? " · " + option.name : ""),
        price: percent(item.price, 100 - item.discount) + (option?.price || 0),
      };
    });
    const subtotal = items.reduce((v, i) => v + i.price * i.qty, 0);
    check(subtotal < 10000000, "Order too large", 400);
    const code = override ?? c.code;
    let coupon,
      discount = 0;
    if (code) {
      coupon = await t.coupon.findUnique({
        where: { code },
        include: { _count: { select: { redemption: true } } },
      });
      check(
        coupon?.active &&
          subtotal >= coupon.minimum &&
          coupon._count.redemption < coupon.limit &&
          !(await t.redemption.count({
            where: { userId, couponId: coupon.id },
          })),
        "Invalid or used coupon. Check minimum spend.",
        422,
      );
      discount = Math.min(coupon.cap, percent(subtotal, coupon.percent));
    }
    const address = addressId
      ? await t.address.findFirstOrThrow({
          where: { id: str.parse(addressId), userId },
        })
      : null;
    let km = address ? distance(r, address) : 0,
      minutes = Math.ceil(km * 4),
      polyline;
    if (address && E.GOOGLE_MAPS_SERVER_API_KEY) {
      const point = ({ lat, lng }) => ({
        location: { latLng: { latitude: lat, longitude: lng } },
      });
      const res = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          signal: AbortSignal.timeout(5000),
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": E.GOOGLE_MAPS_SERVER_API_KEY,
            "X-Goog-FieldMask":
              "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
          },
          body: JSON.stringify({
            origin: point(r),
            destination: point(address),
            travelMode: "DRIVE",
          }),
        },
      );
      const route = (await res.json()).routes?.[0];
      check(route, "Route unavailable", 503);
      km = route.distanceMeters / 1000;
      minutes = Math.ceil(parseInt(route.duration) / 60);
      polyline = route.polyline?.encodedPolyline;
    }
    check(km <= r.radius, "Outside delivery area", 422);
    const s = await t.settings.findFirst(),
      tax = percent(subtotal - discount, 5),
      fee = (s?.fee ?? 2500) + Math.ceil(km) * 500;
    return {
      items,
      restaurantId: r.id,
      subtotal,
      tax,
      discount,
      fee,
      total: subtotal - discount + tax + fee,
      eta: r.eta + minutes,
      distance: +km.toFixed(2),
      polyline,
      commission: percent(subtotal, s?.commission ?? 12),
      couponId: coupon?.id,
      address,
    };
  }
  post("/cart/quote", [C], (u, b) => quote(db, u.id, b.addressId));
  post("/cart/apply-coupon", [C], async (u, b) => {
    const code = z.string().trim().max(40).toUpperCase().parse(b.code);
    if (code) await quote(db, u.id, null, code);
    return db.cart.update({ where: { userId: u.id }, data: { code } });
  });
  const stages =
    "PAYMENT_PENDING ORDER_PLACED ORDER_CONFIRMED PREPARING READY_FOR_PICKUP PICKED_UP OUT_FOR_DELIVERY DELIVERED".split(
      " ",
    );
  const otp = (id) =>
    String(
      crypto
        .createHmac("sha256", E.JWT_ACCESS_SECRET)
        .update(id)
        .digest()
        .readUInt32BE() % 1000000,
    ).padStart(6, "0");
  const scope = (u) =>
    u.role === C
      ? { userId: u.id }
      : u.role === O
        ? {
            restaurant: { ownerId: u.restaurantOwner.id },
            status: { not: "PAYMENT_PENDING" },
          }
        : u.role === D
          ? { partnerId: u.deliveryPartner.id }
          : {};
  const details = {
    restaurant: true,
    partner: { include: { user: { select: { name: true, phone: true } } } },
    payment: { include: { refund: true } },
    orderItem: true,
    history: { orderBy: { createdAt: "asc" } },
    review: true,
    location: true,
  };
  function render(o, u) {
    if (o.userId === u.id && stages.slice(4, 7).includes(o.status))
      o.otp = otp(o.id);
    if (o.location && Date.now() - o.location.updatedAt.getTime() > 60000)
      o.location = null;
    if (u.role === D && o.status === "DELIVERED") {
      delete o.address;
      delete o.phone;
      delete o.lat;
      delete o.lng;
      delete o.note;
    }
    return o;
  }
  get("/delivery/availability", [C], async () => {
    const active = { state: "ACTIVE", verified: true, role: D };
    const available = await db.deliveryPartner.count({
      where: {
        online: true,
        user: active,
        order: { none: { status: { in: stages.slice(4, 7) } } },
      },
    });
    if (E.NODE_ENV !== "development" || !E.DEMO_PASSWORD) return { available };
    const emails = require("../prisma/demo-riders").riders.map(
      ([email]) => email,
    );
    const demo = await db.user.findMany({
      where: {
        ...active,
        email: { in: emails },
        deliveryPartner: { isNot: null },
      },
      select: { name: true },
      orderBy: { email: "asc" },
    });
    return { available, demo: demo.map((r) => r.name) };
  });
  get("/orders", roles, async (u, b, id, { query: q }) =>
    (
      await db.order.findMany({
        where: scope(u),
        include: details,
        take: 100,
        skip: Math.max(0, +q.page - 1 || 0) * 100,
        orderBy: { createdAt: "desc" },
      })
    ).map((o) => render(o, u)),
  );
  for (const tail of ["", "/tracking"])
    get("/orders/:id" + tail, roles, async (u, b, id) =>
      render(
        await db.order.findFirstOrThrow({
          where: { ...scope(u), id },
          include: details,
        }),
        u,
      ),
    );
  post("/orders", [C], async ({ id: userId }, b) => {
    const { key, method, addressId, note } = z
      .object({
        key: z.uuid(),
        method: z.enum(["COD", "ONLINE"]),
        addressId: str,
        note: z.string().max(300).default(""),
      })
      .parse(b);
    check(method === "COD" || payments.enabled, "Payment unavailable", 503);
    const previous = () =>
      db.order.findUnique({
        where: { userId_key: { userId, key } },
        include: { payment: true },
      });
    let order = await previous();
    if (!order)
      try {
        order = await tx(async (t) => {
          const { address, couponId, items, polyline, ...bill } = await quote(
            t,
            userId,
            addressId,
          );
          check(b.total === bill.total, "Total changed. Refresh.", 409);
          const status = method === "COD" ? stages[1] : stages[0];
          const o = await t.order.create({
            data: {
              ...bill,
              userId,
              key,
              status,
              method,
              note,
              address: address.line,
              lat: address.lat,
              lng: address.lng,
              phone: address.phone,
              history: { create: { status } },
              payment: {
                create: {
                  status: method === "COD" ? "DUE" : "PENDING",
                  amount: bill.total,
                },
              },
              orderItem: { create: items },
              redemption: couponId
                ? { create: { userId, couponId } }
                : undefined,
            },
            include: { payment: true },
          });
          await clear(t, userId);
          return o;
        });
        if (method === "COD") await notify(order.id, "order:created");
      } catch (e) {
        order = await previous();
        if (!order) throw e;
      }
    return order.status === stages[0] ? payments.create(order) : order;
  });
  async function change(u, b, id, forced) {
    const next = forced || str.parse(b.status);
    await tx(async (t) => {
      const o = await t.order.findFirstOrThrow({
        where: { ...scope(u), id },
        include: { payment: true },
      });
      const i = stages.indexOf(o.status);
      const cancel =
        (next === "CANCELLED" && u.role === C && [0, 1].includes(i)) ||
        (next === "REJECTED" && u.role === O && i === 1);
      check(
        cancel ||
          (next === stages[i + 1] &&
            ((u.role === O && i >= 1 && i <= 3) ||
              (u.role === D && i >= 4 && i <= 6))),
        "Invalid transition",
        409,
      );
      const data = { status: next, history: { create: { status: next } } };
      if (next === "ORDER_CONFIRMED" && b.eta)
        data.eta = z.int().min(5).max(240).parse(b.eta);
      if (cancel) {
        await t.redemption.deleteMany({ where: { orderId: id } });
        data.payment = {
          update: {
            status: o.payment.status === "PAID" ? "REFUND_DUE" : "VOID",
          },
        };
      }
      if (next === "DELIVERED") {
        check(b.otp === otp(id), "Incorrect delivery code", 400);
        await t.location.deleteMany({ where: { orderId: id } });
        data.earning = { create: { partnerId: o.partnerId, amount: o.fee } };
        if (o.method === "COD") data.payment = { update: { status: "PAID" } };
      }
      await t.order.update({ where: { id, status: o.status }, data });
    });
    await notify(
      id,
      {
        ORDER_CONFIRMED: "order:confirmed",
        READY_FOR_PICKUP: "order:ready",
        DELIVERED: "delivery:completed",
      }[next],
    );
  }
  patch("/orders/:id/status", [O, D], (u, b, id) => change(u, b, id));
  post("/orders/:id/cancel", [C], (u, b, id) => change(u, b, id, "CANCELLED"));
  patch("/delivery/orders/:id/status", [D], (u, b, id) => change(u, b, id));
  post("/delivery/orders/:id/confirm", [D], (u, b, id) =>
    change(u, b, id, "DELIVERED"),
  );
  patch("/delivery/availability", [D], (u, b) =>
    db.deliveryPartner.update({
      where: { userId: u.id },
      data: { online: z.boolean().parse(b.online) },
    }),
  );
  get("/delivery/assignments", [D], (u) =>
    u.deliveryPartner.online
      ? db.order.findMany({
          where: {
            status: "READY_FOR_PICKUP",
            partnerId: null,
            assignment: { none: { partnerId: u.deliveryPartner.id } },
          },
          select: {
            id: true,
            restaurant: true,
            distance: true,
            eta: true,
            fee: true,
          },
        })
      : [],
  );
  for (const accepted of [true, false])
    post(
      "/delivery/assignments/:id/" + (accepted ? "accept" : "reject"),
      [D],
      async (u, b, id) => {
        const partnerId = u.deliveryPartner.id;
        check(u.deliveryPartner.online);
        await tx(async (t) => {
          const where = { id, status: "READY_FOR_PICKUP", partnerId: null };
          if (accepted) {
            check(
              !(await t.order.count({
                where: { partnerId, status: { in: stages.slice(4, 7) } },
              })),
              "Finish your delivery",
              409,
            );
            check(
              (await t.order.updateMany({ where, data: { partnerId } })).count,
              "Already assigned",
              409,
            );
          } else await t.order.findFirstOrThrow({ where });
          await t.assignment.create({
            data: { orderId: id, partnerId, accepted },
          });
        });
        if (accepted) await notify(id, "delivery:assigned");
      },
    );
  post("/delivery/location", [D], async (u, b) => {
    const data = z
        .object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
        })
        .parse(b),
      orderId = str.parse(b.orderId);
    check(
      Math.abs(Date.now() - z.number().parse(b.time)) < 60000,
      "Stale GPS",
      400,
    );
    await tx(async (t) => {
      await t.order.findFirstOrThrow({
        where: {
          id: orderId,
          partnerId: u.deliveryPartner.id,
          status: { in: stages.slice(4, 7) },
        },
      });
      await t.location.upsert({
        where: { orderId },
        create: { orderId, ...data },
        update: data,
      });
    });
    await notify(orderId, "delivery:location_updated");
  });
  get("/delivery/earnings", [D], (u) =>
    db.earning.findMany({ where: { partnerId: u.deliveryPartner.id } }),
  );
};
