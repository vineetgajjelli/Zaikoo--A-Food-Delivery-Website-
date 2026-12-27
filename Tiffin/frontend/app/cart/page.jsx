"use client";
import { Guard } from "../../components/UI";
import { state, save, form, request, useData, rs } from "../../services/api";
import { useEffect, useState, useRef } from "react";
import { loadCheckout, checkout } from "../../services/razorpay";
export function Addresses({ choose }) {
  const { data = [] } = useData("/addresses"),
    loc = state((s) => s.loc);
  return (
    <section className="stack">
      <h2>Addresses</h2>
      {[...data, {}].map((a) => (
        <div className="box stack" key={a.id || "new"}>
          {a.id && (
            <button onClick={() => choose?.(a.id)}>
              {a.label} · {a.line}
            </button>
          )}
          <details open={!data.length}>
            <summary>{a.id ? "Edit address" : "Add address"}</summary>
            <form
              className="stack"
              onSubmit={async (e) => {
                const d = form(e),
                  r = await save(
                    "/addresses" + (a.id ? "/" + a.id : ""),
                    { ...d, lat: +d.lat, lng: +d.lng },
                    a.id ? "patch" : "post",
                  );
                if (r) choose?.(r.id);
              }}
            >
              {["label", "line", "phone", "lat", "lng"].map((k) => (
                <label key={k}>
                  {k}
                  <input name={k} required defaultValue={a[k] ?? loc[k]} />
                </label>
              ))}
              <button className="btn">Save address</button>
            </form>
            {a.id && (
              <button onClick={() => save("/addresses/" + a.id, {}, "delete")}>
                Delete
              </button>
            )}
          </details>
        </div>
      ))}
    </section>
  );
}
export default function Cart() {
  return (
    <Guard role="CUSTOMER">
      <Bag />
    </Guard>
  );
}
function Bag() {
  const { data: c, error } = useData("/cart"),
    { data: addresses = [] } = useData("/addresses"),
    { data: config } = useData("/payments/config"),
    [id, choose] = useState(""),
    [bill, set] = useState(),
    [busy, lock] = useState(false),
    [method, setMethod] = useState("COD"),
    [problem, setProblem] = useState(""),
    key = useRef(null);
  const addressId = addresses.find((a) => a.id === id)?.id || addresses[0]?.id;
  useEffect(() => {
    let live = true;
    set(null);
    key.current = null;
    if (c?.cartItem.length)
      request("/cart/quote", "post", { addressId })
        .then((b) => live && set(b))
        .catch((e) => live && set({ error: e.message }));
    return () => {
      live = false;
    };
  }, [c, addressId]);
  async function pay(e) {
    const d = form(e);
    const online = method !== "COD";
    setProblem("");
    lock(true);
    try {
      if (online) {
        if (!config?.enabled) throw Error("Online payments are unavailable.");
        await loadCheckout();
      }
      key.current ??= crypto.randomUUID();
      const o = await request("/orders", "post", {
        ...d,
        method: online ? "ONLINE" : "COD",
        addressId,
        total: bill.total,
        key: key.current,
      });
      if (o.status === "PAYMENT_PENDING")
        await checkout(o, config.key, method === "UPI");
      location.assign("/orders#order-" + o.id);
    } catch (e) {
      setProblem(e.message);
      lock(false);
    }
  }
  if (problem)
    return (
      <section className="box stack narrow">
        <p role="alert">{problem}</p>
        <a className="btn" href="/orders">
          Check orders and pending payments
        </a>
        <button onClick={() => setProblem("")}>Back to cart</button>
      </section>
    );
  if (!c?.cartItem.length && busy)
    return <p role="status">Waiting for Razorpay checkout…</p>;
  if (!c?.cartItem.length)
    return (
      <div className="box narrow">
        <h2>{error || (!c ? "Loading…" : "Your cart is empty")}</h2>
        <a href="/">Find food</a>
      </div>
    );
  return (
    <div className="narrow stack">
      <h1>{c.cartItem[0].item.restaurant.name}</h1>
      {c.cartItem.map((i) => {
        const url = "/cart/items/" + i.id;
        return (
          <div key={i.id} className="stack box">
            <div className="between">
              <b>
                {i.item.name} {i.option?.name}
              </b>
              <div className="row">
                <button
                  className="circle"
                  onClick={() =>
                    save(
                      url,
                      { qty: i.qty - 1 },
                      i.qty === 1 ? "delete" : "patch",
                    )
                  }
                >
                  −
                </button>
                {i.qty}
                <button
                  className="circle"
                  onClick={() => save(url, { qty: i.qty + 1 }, "patch")}
                >
                  +
                </button>
              </div>
            </div>
            <input
              placeholder="Cooking instructions"
              defaultValue={i.note}
              onBlur={(e) => {
                if (e.target.value !== i.note)
                  save(url, { note: e.target.value }, "patch");
              }}
            />
          </div>
        );
      })}
      <form
        className="row"
        onSubmit={(e) => save("/cart/apply-coupon", form(e))}
      >
        <input name="code" placeholder="Coupon code" defaultValue={c.code} />
        <button className="btn secondary">Apply</button>
      </form>
      <Addresses choose={choose} />
      {addresses.length > 0 && (
        <select value={addressId} onChange={(e) => choose(e.target.value)}>
          {addresses.map((a) => (
            <option key={a.id} value={a.id}>
              {a.line}
            </option>
          ))}
        </select>
      )}
      {bill?.error ||
        (bill && (
          <form className="stack box" onSubmit={pay}>
            <h2>Checkout · {bill.eta} min</h2>
            {["subtotal", "discount", "tax", "fee", "total"].map((k) => (
              <p className="between" key={k}>
                {k}
                <b>{rs(bill[k])}</b>
              </p>
            ))}
            <input name="note" placeholder="Delivery instructions" />
            <label htmlFor="method">Payment method</label>
            <select
              id="method"
              name="method"
              disabled={busy}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="COD">Cash on delivery</option>
              <option disabled={!config?.enabled} value="UPI">
                UPI · App or QR code
              </option>
              <option disabled={!config?.enabled} value="ONLINE">
                Razorpay · Cards, netbanking and more
              </option>
            </select>
            {!config?.enabled && (
              <small>UPI and online payments are currently unavailable.</small>
            )}
            {method !== "COD" && config?.key?.startsWith("rzp_test_") && (
              <strong>Razorpay test mode · No real charges</strong>
            )}
            <button className="btn" disabled={!addressId || busy}>
              {busy
                ? "Please wait…"
                : method === "COD"
                  ? "Place order"
                  : "Pay securely"}{" "}
              · {rs(bill.total)}
            </button>
          </form>
        ))}
    </div>
  );
}
