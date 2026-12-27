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
  route,
}) => {
  const [C, O, D, A] = roles,
    geo = {
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    },
    money = z.int().min(0).max(1000000),
    image = z
      .string()
      .regex(/^(\/photos\/\d+\.webp|https:\/\/res\.cloudinary\.com\/[^ ]+)$/);
  const menu = {
    where: { archived: false },
    include: { category: true, option: { where: { active: true } } },
    orderBy: { createdAt: "asc" },
  };
  const visible = { approved: true, owner: { user: { state: "ACTIVE" } } };
  get("/discover", null, async () => ({
    categories: await db.foodCategory.findMany({ orderBy: { id: "asc" } }),
    settings: await db.settings.findFirst(),
    coupons: await db.coupon.findMany({ where: { active: true } }),
    popular: await db.menuItem.findMany({
      where: { restaurant: visible, available: true, archived: false },
      distinct: ["restaurantId"],
      take: 15,
    }),
  }));
  for (const path of ["/restaurants", "/restaurants/nearby"])
    get(path, null, async (_, b, id, { query: q }) => {
      const match = {
        contains: z
          .string()
          .max(100)
          .parse(q.q || ""),
        mode: "insensitive",
      };
      const list = await db.restaurant.findMany({
        where: {
          ...visible,
          menuItem: {
            some: {
              archived: false,
              categoryId: q.category || undefined,
              veg: q.veg ? true : undefined,
            },
          },
          OR: [
            { name: match },
            { cuisine: match },
            { menuItem: { some: { name: match, archived: false } } },
          ],
        },
        include: { hours: true },
        orderBy: { id: "asc" },
      });
      const rows = list
        .map((r) => ({
          ...r,
          distance: +distance(r, {
            lat: +q.lat || 17.4126,
            lng: +q.lng || 78.4347,
          }).toFixed(1),
          open: isOpen(r),
        }))
        .filter(
          (r) =>
            r.distance <= r.radius &&
            r.rating >= (+q.rating || 0) &&
            r.cost <= (+q.price || 1e7) &&
            r.eta <= (+q.time || 300) &&
            (!q.open || r.open) &&
            (!q.offers || r.offer),
        );
      const sort = path.endsWith("nearby") ? "distance" : q.sort;
      if (["rating", "distance", "cost", "eta"].includes(sort))
        rows.sort((a, b) => (a[sort] - b[sort]) * (sort === "rating" ? -1 : 1));
      const start = Math.max(0, (+q.page || 1) - 1) * 8;
      return { list: rows.slice(start, start + 8), total: rows.length };
    });
  get("/restaurants/:id", null, async (_, b, id) => {
    const r = await db.restaurant.findFirstOrThrow({
      where: { id, ...visible },
      include: {
        menuItem: menu,
        hours: true,
        review: { include: { user: { select: { name: true } } } },
      },
    });
    return { ...r, open: isOpen(r) };
  });
  get("/restaurants/:id/menu", null, (_, b, id) =>
    db.menuItem.findMany({
      ...menu,
      where: { restaurantId: id, archived: false, restaurant: visible },
    }),
  );
  get("/menu-items/:id", null, (_, b, id) =>
    db.menuItem.findFirstOrThrow({
      where: { id, archived: false, restaurant: visible },
      include: menu.include,
    }),
  );
  get("/owner", [O], (u) =>
    db.restaurant.findMany({
      where: { ownerId: u.restaurantOwner.id },
      include: { menuItem: menu, hours: true },
    }),
  );
  for (const edit of [true, false]) {
    const method = edit ? patch : post,
      end = edit ? "/:id" : "";
    method("/restaurants" + end, [O], (u, b, id) => {
      const { start, end, ...data } = z
        .object({
          name: str,
          image,
          cuisine: str,
          line: str,
          ...geo,
          radius: z.int().min(1).max(100),
          eta: z.int().min(1).max(180),
          cost: money,
          open: z.boolean(),
          start: z.int().min(0),
          end: z.int().max(1440),
        })
        .parse(b);
      check(start < end, "Invalid hours", 400);
      const ownerId = u.restaurantOwner.id;
      return edit
        ? db.restaurant.update({
            where: { id, ownerId },
            data: {
              ...data,
              hours: {
                upsert: { create: { start, end }, update: { start, end } },
              },
            },
          })
        : db.restaurant.create({
            data: { ...data, ownerId, hours: { create: { start, end } } },
          });
    });
    method("/menu-items" + end, [O], async (u, b, id) => {
      const { option, ...data } = z
        .object({
          name: str,
          image,
          description: str,
          price: money.min(100),
          discount: z.int().min(0).max(95),
          veg: z.boolean(),
          available: z.boolean(),
          categoryId: str,
          option: z.array(z.object({ name: str, price: money })).optional(),
        })
        .parse(b);
      const ownerId = u.restaurantOwner.id;
      if (edit)
        return db.menuItem.update({
          where: { id, restaurant: { ownerId } },
          data: {
            ...data,
            option: option
              ? {
                  updateMany: {
                    where: { active: true },
                    data: { active: false },
                  },
                  create: option,
                }
              : undefined,
          },
        });
      const restaurantId = str.parse(b.restaurantId);
      await db.restaurant.findFirstOrThrow({
        where: { id: restaurantId, ownerId },
      });
      return db.menuItem.create({
        data: { ...data, restaurantId, option: { create: option || [] } },
      });
    });
    method("/addresses" + end, [C], (u, b, id) => {
      const data = z
          .object({
            label: str,
            line: str,
            phone: z.string().regex(/^\+?\d{10,14}$/),
            ...geo,
          })
          .parse(b),
        userId = u.id;
      return edit
        ? db.address.update({ where: { id, userId }, data })
        : db.address.create({ data: { ...data, userId } });
    });
  }
  del("/menu-items/:id", [O], (u, b, id) =>
    db.menuItem.update({
      where: { id, restaurant: { ownerId: u.restaurantOwner.id } },
      data: { archived: true },
    }),
  );
  patch("/me", roles, async (u, b) => {
    await db.user.update({
      where: { id: u.id },
      data: z
        .object({
          name: str,
          photo: image,
          phone: z.string().max(16),
          notify: z.boolean(),
          deletion: z.literal(true),
        })
        .partial()
        .parse(b),
    });
  });
  post("/upload", roles, async (u, b, id, req, res) => {
    check(E.CLOUDINARY_API_KEY, "Configure Cloudinary first", 400);
    await new Promise((yes, no) =>
      require("multer")({ limits: { files: 1, fileSize: 5000000 } }).single(
        "file",
      )(req, res, (e) => (e ? no(e) : yes())),
    );
    check(
      /^image\/(png|jpeg|webp)$/.test(req.file?.mimetype),
      "Invalid image",
      400,
    );
    const bytes = await require("sharp")(req.file.buffer, {
      limitInputPixels: 20000000,
    })
      .rotate()
      .resize(1200, 1200, { fit: "inside" })
      .webp()
      .toBuffer();
    const cloud = require("cloudinary").v2;
    cloud.config({
      cloud_name: E.CLOUDINARY_CLOUD_NAME,
      api_key: E.CLOUDINARY_API_KEY,
      api_secret: E.CLOUDINARY_API_SECRET,
    });
    return {
      url: (
        await cloud.uploader.upload(
          "data:image/webp;base64," + bytes.toString("base64"),
        )
      ).secure_url,
    };
  });
  for (const [path, model, include] of [
    ["addresses", "address"],
    ["favourites", "favourite", { restaurant: true }],
    ["notifications", "notification"],
    ["support", "ticket"],
  ])
    get("/" + path, roles, (u) =>
      db[model].findMany({
        where: { userId: u.id },
        include,
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  del("/addresses/:id", [C], (u, b, id) =>
    db.address.delete({ where: { id, userId: u.id } }),
  );
  post("/favourites", [C], (u, b) =>
    db.favourite.create({
      data: { userId: u.id, restaurantId: str.parse(b.restaurantId) },
    }),
  );
  del("/favourites/:id", [C], (u, b, id) =>
    db.favourite.deleteMany({ where: { userId: u.id, restaurantId: id } }),
  );
  patch("/notifications/read", roles, (u) =>
    db.notification.updateMany({
      where: { userId: u.id },
      data: { read: true },
    }),
  );
  post("/support", roles, async (u, b) => {
    const orderId = str.optional().parse(b.orderId);
    if (orderId)
      await db.order.findFirstOrThrow({ where: { id: orderId, userId: u.id } });
    return db.ticket.create({
      data: { text: str.parse(b.text), orderId, userId: u.id },
    });
  });
  post("/reviews", [C], (u, b) =>
    tx(async (t) => {
      const { orderId, text, stars } = z
        .object({ orderId: str, text: str, stars: z.int().min(1).max(5) })
        .parse(b);
      const { restaurantId } = await t.order.findFirstOrThrow({
        where: { id: orderId, userId: u.id, status: "DELIVERED" },
      });
      await t.review.create({
        data: { orderId, restaurantId, userId: u.id, text, stars },
      });
      await rating(t, restaurantId);
    }),
  );
  async function rating(t, restaurantId) {
    const { _avg } = await t.review.aggregate({
      where: { restaurantId },
      _avg: { stars: true },
    });
    await t.restaurant.update({
      where: { id: restaurantId },
      data: { rating: _avg.stars || 0 },
    });
  }
  const users = {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      verified: true,
      state: true,
      deletion: true,
    },
  };
  for (const [path, model, opts] of [
    ["users", "user", users],
    ["restaurants", "restaurant"],
    ["orders", "order"],
    ["payments", "payment", { include: { order: true, refund: true } }],
    ["reviews", "review"],
    ["support", "ticket"],
    ["audit", "auditLog"],
    ["coupons", "coupon"],
  ])
    get("/admin/" + path, [A], (_, b, id, { query }) =>
      db[model].findMany({
        ...opts,
        take: 100,
        skip: Math.max(0, +query.page - 1 || 0) * 100,
        orderBy: { createdAt: "desc" },
      }),
    );
  get("/admin/dashboard", [A], async () => ({
    customers: await db.user.count({ where: { role: C } }),
    restaurants: await db.restaurant.count(),
    online: await db.deliveryPartner.count({ where: { online: true } }),
    pending: await db.user.count({ where: { state: "PENDING" } }),
    payments: await db.payment.groupBy({ by: ["status"], _count: true }),
    orders: await db.order.groupBy({
      by: ["status"],
      _count: true,
      _sum: { total: true, commission: true },
    }),
  }));
  for (const p of ["/users/:id/status", "/delivery-partners/:id/approve"])
    patch("/admin" + p, [A], (_, b, id) =>
      db.user.update({
        where: { id, role: p.startsWith("/users") ? { not: A } : D },
        data: {
          state: z
            .enum(["ACTIVE", "REJECTED", "SUSPENDED"])
            .parse(b.state || "ACTIVE"),
          refreshToken: { deleteMany: {} },
        },
        ...users,
      }),
    );
  patch("/admin/restaurants/:id/approve", [A], (_, b, id) =>
    db.restaurant.update({
      where: { id },
      data: { approved: z.boolean().parse(b.approved) },
    }),
  );
  patch("/admin/support/:id", [A], (_, b, id) =>
    db.ticket.update({ where: { id }, data: { reply: str.parse(b.reply) } }),
  );
  del("/admin/reviews/:id", [A], (_, b, id) =>
    tx(async (t) =>
      rating(t, (await t.review.delete({ where: { id } })).restaurantId),
    ),
  );
  post("/admin/categories", [A], (_, b) =>
    db.foodCategory.create({ data: z.object({ name: str, image }).parse(b) }),
  );
  post("/admin/coupons", [A], (_, b) =>
    db.coupon.create({
      data: z
        .object({
          code: str.toUpperCase(),
          cap: money,
          minimum: money,
          percent: z.int().min(1).max(100),
          limit: z.int().positive(),
        })
        .parse(b),
    }),
  );
  patch("/admin/coupons/:id", [A], (_, b, id) =>
    db.coupon.update({
      where: { id },
      data: { active: z.boolean().parse(b.active) },
    }),
  );
  patch("/admin/settings", [A], (_, b) => {
    const data = z
      .object({ banner: str, commission: z.int().min(0).max(100), fee: money })
      .parse(b);
    return db.settings.upsert({
      where: { id: "main" },
      create: { id: "main", ...data },
      update: data,
    });
  });
};
function distance(a, b) {
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(((a.lat - b.lat) * Math.PI) / 360) ** 2 +
            Math.cos((a.lat * Math.PI) / 180) *
              Math.cos((b.lat * Math.PI) / 180) *
              Math.sin(((a.lng - b.lng) * Math.PI) / 360) ** 2,
        ),
      ),
    )
  );
}
function isOpen(r) {
  const m = (Math.floor(Date.now() / 60000) + 330) % 1440;
  return r.open && (!r.hours || (m >= r.hours.start && m < r.hours.end));
}
Object.assign(module.exports, { distance, isOpen });
