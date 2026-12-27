const crypto = require("crypto");
module.exports = ({ db, E, tx, z, check, str, roles, notify, post, get }) => {
  const enabled = !!(
    E.RAZORPAY_KEY_ID &&
    E.RAZORPAY_KEY_SECRET &&
    E.RAZORPAY_WEBHOOK_SECRET
  );
  if (enabled && E.NODE_ENV !== "production")
    check(E.RAZORPAY_KEY_ID.startsWith("rzp_test_"));
  const gateway =
    enabled &&
    new (require("razorpay"))({
      key_id: E.RAZORPAY_KEY_ID,
      key_secret: E.RAZORPAY_KEY_SECRET,
    });
  function signature(raw, secret, sig) {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(raw)
      .digest("hex");
    check(
      typeof sig === "string" &&
        Buffer.byteLength(sig) === 64 &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig)),
      "Invalid signature",
      400,
    );
  }
  async function create(o) {
    check(
      enabled && o.status === "PAYMENT_PENDING",
      "Payment unavailable",
      409,
    );
    if (!o.payment.gateway) {
      const rp = await gateway.orders.create({
        amount: o.total,
        currency: "INR",
        receipt: o.id,
      });
      await db.payment.updateMany({
        where: { orderId: o.id, gateway: null },
        data: { gateway: rp.id },
      });
    }
    return db.order.findUnique({
      where: { id: o.id },
      include: { payment: true },
    });
  }
  async function reconcile(paymentId, event, userId, expectedOrder) {
    const p = await gateway.payments.fetch(paymentId);
    if (expectedOrder)
      check(p.order_id === expectedOrder, "Order mismatch", 409);
    const result = await tx(async (t) => {
      const payment = await t.payment.findFirstOrThrow({
        where: { gateway: str.parse(p.order_id), order: { userId } },
        include: { order: true },
      });
      check(
        p.id === paymentId &&
          Number(p.amount) === payment.amount &&
          p.currency === "INR" &&
          p.status === "captured" &&
          p.captured === true,
        "Capture mismatch",
        409,
      );
      if (event) await t.webhook.create({ data: { event } });
      if (payment.transaction) {
        check(payment.transaction === p.id, "Payment conflict", 409);
        return;
      }
      const pending = payment.order.status === "PAYMENT_PENDING";
      await t.payment.update({
        where: { id: payment.id },
        data: { transaction: p.id, status: pending ? "PAID" : "REFUND_DUE" },
      });
      if (pending)
        await t.order.update({
          where: { id: payment.orderId, status: "PAYMENT_PENDING" },
          data: {
            status: "ORDER_PLACED",
            history: { create: { status: "ORDER_PLACED" } },
          },
        });
      return payment.orderId;
    });
    if (result) await notify(result, "order:created");
    return { ok: true };
  }
  async function webhook(req, res) {
    check(enabled, "Payments unavailable", 503);
    signature(
      req.body,
      E.RAZORPAY_WEBHOOK_SECRET,
      req.get("x-razorpay-signature"),
    );
    const event = str.parse(req.get("x-razorpay-event-id"));
    if (await db.webhook.findUnique({ where: { event } }))
      return res.json({ ok: true });
    const data = JSON.parse(req.body),
      p = data.payload.payment?.entity,
      r = data.payload.refund?.entity;
    if (["payment.captured", "order.paid"].includes(data.event))
      await reconcile(p.id, event);
    else
      await tx(async (t) => {
        await t.webhook.create({ data: { event } });
        if (data.event === "payment.failed")
          await t.payment.updateMany({
            where: { gateway: str.parse(p.order_id), status: "PENDING" },
            data: { status: "FAILED" },
          });
        if (r && ["refund.processed", "refund.failed"].includes(data.event)) {
          const refund = await t.refund.update({
            where: { reference: str.parse(r.id) },
            data: { status: r.status.toUpperCase() },
            include: { payment: true },
          });
          const sum = await t.refund.aggregate({
            where: { paymentId: refund.paymentId, status: "PROCESSED" },
            _sum: { amount: true },
          });
          await t.payment.update({
            where: { id: refund.paymentId },
            data: {
              status:
                sum._sum.amount === refund.payment.amount
                  ? "REFUNDED"
                  : sum._sum.amount
                    ? "PARTIAL_REFUND"
                    : "REFUND_DUE",
            },
          });
        }
      });
    res.json({ ok: true });
  }
  get("/payments/config", null, () => ({
    enabled,
    key: enabled ? E.RAZORPAY_KEY_ID : null,
  }));
  post("/payments/create-order", [roles[0]], async (u, b) =>
    create(
      await db.order.findFirstOrThrow({
        where: { id: str.parse(b.orderId), userId: u.id },
        include: { payment: true },
      }),
    ),
  );
  post("/payments/verify", [roles[0]], async (u, b) => {
    check(enabled, "Payments unavailable", 503);
    const payment = await db.payment.findFirstOrThrow({
      where: {
        gateway: str.parse(b.razorpay_order_id),
        order: { userId: u.id },
      },
    });
    signature(
      payment.gateway + "|" + str.parse(b.razorpay_payment_id),
      E.RAZORPAY_KEY_SECRET,
      b.razorpay_signature,
    );
    return reconcile(b.razorpay_payment_id, null, u.id, payment.gateway);
  });
  get("/payments/:id", [roles[0], roles[3]], (u, b, id) =>
    db.payment.findFirstOrThrow({
      where: { id, order: u.role === "ADMIN" ? {} : { userId: u.id } },
      include: { refund: true },
    }),
  );
  post("/payments/:id/refund", [roles[3]], async (u, b, id) => {
    check(enabled, "Payments unavailable", 503);
    const amount = z.int().positive().parse(b.amount);
    const { payment, refund } = await tx(async (t) => {
      const payment = await t.payment.findUniqueOrThrow({
        where: { id },
        include: { refund: true, order: true },
      });
      check(
        payment.transaction &&
          ["CANCELLED", "DELIVERED", "REJECTED"].includes(
            payment.order.status,
          ) &&
          payment.refund
            .filter((r) => r.status !== "FAILED")
            .reduce((v, r) => v + r.amount, amount) <= payment.amount,
        "Invalid refund",
        409,
      );
      const refund = await t.refund.create({
        data: { paymentId: payment.id, amount, status: "REQUESTED" },
      });
      return { payment, refund };
    });
    const result = await gateway.payments.refund(payment.transaction, {
      amount,
      receipt: refund.id,
    });
    return db.refund.update({
      where: { id: refund.id },
      data: { reference: result.id, status: "SUBMITTED" },
    });
  });
  return { create, enabled, webhook };
};
