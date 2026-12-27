"use client";
import { Guard } from "../../components/UI";
import Tracking from "./Tracking";
import { Arrival } from "../../components/RecentOrders";
import { checkout, loadCheckout } from "../../services/razorpay";
import {
  state,
  save,
  form,
  rs,
  useData,
  pretty,
  refresh,
  request,
  toast,
} from "../../services/api";
import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from "recharts";
const stages =
  "PAYMENT_PENDING ORDER_PLACED ORDER_CONFIRMED PREPARING READY_FOR_PICKUP PICKED_UP OUT_FOR_DELIVERY DELIVERED".split(
    " ",
  );
function PendingPayment({ order, config }) {
  const [busy, lock] = useState(false);
  const [notice, setNotice] = useState("");
  async function resume(upi) {
    lock(true);
    setNotice("");
    try {
      await loadCheckout();
      const current = await request("/payments/create-order", "post", {
        orderId: order.id,
      });
      const result = await checkout(current, config.key, upi);
      if (result === "dismissed")
        setNotice("Checkout closed. Payment is still pending.");
    } catch (err) {
      setNotice(err.message);
    } finally {
      lock(false);
      refresh();
    }
  }
  return (
    <div className="stack">
      <p>If money was debited, wait for confirmation before trying again.</p>
      {config?.enabled ? (
        <>
          {config.key.startsWith("rzp_test_") && (
            <strong>Razorpay test mode · No real charges</strong>
          )}
          <button className="btn" disabled={busy} onClick={() => resume(true)}>
            Pay by UPI · {rs(order.total)}
          </button>
          <button disabled={busy} onClick={() => resume(false)}>
            Other Razorpay options
          </button>
        </>
      ) : (
        <small>Online payments are currently unavailable.</small>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
function GPS({ orderId }) {
  const [on, toggle] = useState(false);
  useEffect(() => {
    if (!on) return;
    if (!navigator.geolocation) {
      toggle(false);
      toast("Location sharing requires HTTPS or localhost.");
      return;
    }
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (Date.now() - last < 7000) return;
        last = Date.now();
        request("/delivery/location", "post", {
          orderId,
          time: timestamp,
          lat: coords.latitude,
          lng: coords.longitude,
        }).catch((e) => toast(e.message));
      },
      () => {
        toggle(false);
        toast("Location unavailable. Allow location access and try again.");
      },
      { enableHighAccuracy: true },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on, orderId]);
  return (
    <button onClick={() => toggle(!on)}>
      {on ? "Stop sharing" : "Share live location"}
    </button>
  );
}
export default function Orders() {
  return (
    <Guard>
      <List />
    </Guard>
  );
}
function List() {
  const { role } = state((s) => s.user),
    [page, set] = useState(1),
    { data: orders, error } = useData("/orders?page=" + page),
    data = orders ?? [];
  const loaded = data.length > 0;
  useEffect(() => {
    if (loaded && page === 1 && location.hash.startsWith("#order-"))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [loaded, page]);
  useEffect(() => {
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, []);
  const customer = role === "CUSTOMER",
    owner = role === "RESTAURANT_OWNER",
    rider = role === "DELIVERY_PARTNER";
  const { data: config } = useData(
    customer && data.some((o) => o.status === "PAYMENT_PENDING")
      ? "/payments/config"
      : null,
  );
  const { data: fleet } = useData(
    customer &&
      data.some(
        (o) =>
          !o.partner &&
          stages.indexOf(o.status) >= 1 &&
          stages.indexOf(o.status) <= 4,
      )
      ? "/delivery/availability"
      : null,
  );
  return (
    <section className="narrow stack">
      <h2>
        {customer
          ? page === 1
            ? "Recent orders"
            : "Earlier orders"
          : "Orders"}
      </h2>
      {!customer && !!data.length && (
        <div className="box">
          <h3>Order value in rupees · this page</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart
              data={data.map((o) => ({
                day: o.createdAt.slice(5, 10),
                value: o.total / 100,
              }))}
            >
              <XAxis dataKey="day" />
              <Tooltip />
              <Bar dataKey="value" fill="#ff5722" />
            </BarChart>
          </ResponsiveContainer>
          <a
            download="orders.csv"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(
                [
                  "ID,Status,Paise",
                  ...data.map((o) => [o.id, o.status, o.total].join(",")),
                ].join("\n"),
              )
            }
          >
            Export CSV
          </a>
        </div>
      )}
      {error ||
        (!orders ? "Loading orders…" : !data.length && "No orders here yet.")}
      {data.map((o, index) => {
        const i = stages.indexOf(o.status),
          url = "/orders/" + o.id,
          next = stages[i + 1],
          advance = (status) =>
            save(
              url + "/status",
              {
                status,
                eta:
                  i === 1 ? +prompt("Minutes to delivery", o.eta) : undefined,
                otp: i === 6 ? prompt("Delivery code") : undefined,
              },
              "patch",
            );
        return (
          <article key={o.id} id={"order-" + o.id} className="box stack">
            <div className="between">
              <h3>{o.restaurant.name}</h3>
              <b className="orange">{pretty(o.status)}</b>
            </div>
            <small>
              #{o.id.slice(-7)} · {new Date(o.createdAt).toLocaleString()}
              {!customer && " · ETA " + o.eta + " min"}
            </small>
            {customer && <Arrival order={o} />}
            {o.orderItem.map((x) => (
              <p key={x.id}>
                {x.qty} × {x.name} · {rs(x.qty * x.price)} {x.note}
              </p>
            ))}
            <b>
              {rs(o.total)} · {o.method} · {pretty(o.payment?.status)}
            </b>
            {customer && <h4>Delivery details</h4>}
            {customer && i === 0 && (
              <PendingPayment order={o} config={config} />
            )}
            <p>
              {o.address} {o.phone} {o.note}
            </p>
            {o.history.map((x) => pretty(x.status)).join(" → ")}
            {customer && i >= 1 && i <= 6 && (
              <Tracking order={o} fleet={fleet} index={index} />
            )}
            {o.partner && (!customer || i === 7) && (
              <p>
                Courier · {o.partner.user.name} {o.partner.user.phone}
              </p>
            )}
            {o.otp && <b>Delivery code {o.otp} · Share only on receipt</b>}
            {!customer && o.location?.lat != null && (
              <a
                href={
                  "https://maps.google.com/?q=" +
                  o.location.lat +
                  "," +
                  o.location.lng
                }
              >
                Locate courier
              </a>
            )}
            {customer && (
              <>
                <a
                  download="receipt.txt"
                  href={
                    "data:text/plain;charset=utf-8," +
                    encodeURIComponent(
                      [
                        o.restaurant.name,
                        o.id,
                        o.createdAt,
                        ...o.orderItem.map(
                          (x) =>
                            x.qty + " × " + x.name + " " + rs(x.price * x.qty),
                        ),
                        ...["subtotal", "tax", "discount", "fee", "total"].map(
                          (k) => k + " " + rs(o[k]),
                        ),
                        o.payment?.status,
                      ].join("\n"),
                    )
                  }
                >
                  Download receipt
                </a>
                {[0, 1].includes(i) && (
                  <button
                    onClick={() =>
                      confirm("Cancel order?") && save(url + "/cancel")
                    }
                  >
                    Cancel order
                  </button>
                )}
                <button
                  onClick={async () => {
                    if (
                      !confirm(
                        "Add these dishes and replace any other restaurant in your cart?",
                      )
                    )
                      return;
                    for (const x of o.orderItem)
                      if (
                        !(await save("/cart/items", {
                          itemId: x.itemId,
                          optionId: x.optionId,
                          qty: x.qty,
                          replace: true,
                        }))
                      )
                        return;
                    location.assign("/cart");
                  }}
                >
                  Order again
                </button>
                {i === 7 && !o.review && (
                  <form
                    className="row"
                    onSubmit={(e) => {
                      const d = form(e);
                      save("/reviews", {
                        orderId: o.id,
                        text: d.text,
                        stars: +d.stars,
                      });
                    }}
                  >
                    <input
                      name="stars"
                      type="number"
                      min="1"
                      max="5"
                      defaultValue="5"
                    />
                    <input name="text" required placeholder="Review" />
                    <button>Rate</button>
                  </form>
                )}
              </>
            )}
            {owner && i === 1 && (
              <button onClick={() => advance("REJECTED")}>Reject</button>
            )}
            {rider && i >= 4 && i <= 6 && (
              <>
                <GPS orderId={o.id} />
                <a href={"https://maps.google.com/?q=" + o.lat + "," + o.lng}>
                  Navigate
                </a>
              </>
            )}
            {((owner && i >= 1 && i <= 3) || (rider && i >= 4 && i <= 6)) && (
              <button className="btn" onClick={() => advance(next)}>
                Mark {pretty(next)}
              </button>
            )}
          </article>
        );
      })}
      <div className="between">
        <button disabled={page === 1} onClick={() => set(page - 1)}>
          Previous
        </button>
        <button disabled={data.length < 100} onClick={() => set(page + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
