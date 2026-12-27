const crypto = require("node:crypto");
const mockFetch = jest.fn();
jest.mock("razorpay", () =>
  jest.fn(() => ({ payments: { fetch: mockFetch } })),
);

const routes = {};
const payment = {
  id: "p",
  gateway: "order_1",
  amount: 12000,
  orderId: "o",
  order: { status: "PAYMENT_PENDING" },
};
const db = {
  payment: {
    findFirstOrThrow: jest.fn(async () => payment),
    update: jest.fn(),
  },
  order: { update: jest.fn() },
};
require("../src/payments")({
  E: {
    RAZORPAY_KEY_ID: "rzp_test_mock",
    RAZORPAY_KEY_SECRET: "test",
    RAZORPAY_WEBHOOK_SECRET: "hook",
  },
  roles: ["CUSTOMER"],
  db,
  str: require("zod").z.string(),
  tx: (fn) => fn(db),
  check: (ok, msg) => {
    if (!ok) throw Error(msg);
  },
  notify: jest.fn(),
  get: jest.fn(),
  post: (path, roles, fn) => {
    routes[path] = fn;
  },
});
const verify = (overrides = {}) =>
  routes["/payments/verify"](
    { id: "customer" },
    {
      razorpay_order_id: "order_1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: crypto
        .createHmac("sha256", "test")
        .update("order_1|pay_1")
        .digest("hex"),
      ...overrides,
    },
  );
const captured = {
  id: "pay_1",
  order_id: "order_1",
  status: "captured",
  captured: true,
  amount: 12000,
  currency: "INR",
};
beforeEach(() => jest.clearAllMocks());
test("invalid signature stops before gateway lookup", async () => {
  await expect(verify({ razorpay_signature: "invalid" })).rejects.toThrow(
    "Invalid signature",
  );
  expect(mockFetch).not.toHaveBeenCalled();
});
test.each([
  { amount: 1 },
  { captured: false },
  { order_id: "order_other" },
  { currency: "USD" },
])("rejects capture mismatch %j", async (changes) => {
  mockFetch.mockResolvedValueOnce({ ...captured, ...changes });
  await expect(verify()).rejects.toThrow();
  expect(db.payment.update).not.toHaveBeenCalled();
});
test("verified capture places the order once", async () => {
  mockFetch.mockResolvedValue(captured);
  await verify();
  db.payment.findFirstOrThrow
    .mockResolvedValueOnce(payment)
    .mockResolvedValueOnce({ ...payment, transaction: "pay_1" });
  await verify();
  expect(db.order.update).toHaveBeenCalledTimes(1);
  expect(db.payment.update.mock.calls[0][0].data.status).toBe("PAID");
});
