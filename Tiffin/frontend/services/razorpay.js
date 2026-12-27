import { request } from "./api";

let loading;
export function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return (loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(fail, 15000);
    function fail() {
      clearTimeout(timer);
      loading = null;
      script.remove();
      reject(
        Error("Razorpay could not load. Check your connection and retry."),
      );
    }
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.Razorpay) resolve();
      else fail();
    };
    document.head.appendChild(script);
  }));
}

export function checkout(order, key, upi) {
  if (!key || !order.payment?.gateway || order.status !== "PAYMENT_PENDING")
    throw Error("Check the current payment status in Orders.");
  return new Promise((resolve, reject) => {
    let verifying = false;
    new window.Razorpay({
      key,
      name: "Zaikoo",
      description: "Order #" + order.id.slice(-7),
      order_id: order.payment.gateway,
      amount: order.total,
      currency: "INR",
      theme: { color: "#c33b09" },
      ...(upi && {
        config: {
          display: {
            blocks: {
              upi: { name: "Pay by UPI", instruments: [{ method: "upi" }] },
            },
            sequence: ["block.upi"],
            preferences: { show_default_blocks: false },
          },
        },
      }),
      modal: {
        ondismiss: () => {
          if (!verifying) resolve("dismissed");
        },
      },
      handler: async (data) => {
        if (verifying) return;
        verifying = true;
        try {
          if (data.razorpay_order_id !== order.payment.gateway) throw Error();
          await request("/payments/verify", "post", data);
          resolve("verified");
        } catch {
          reject(
            Error(
              "Payment not confirmed yet. If debited, check Orders before paying again.",
            ),
          );
        }
      },
    }).open();
  });
}
