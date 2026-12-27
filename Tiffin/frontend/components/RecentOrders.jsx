"use client";
import { useEffect, useState } from "react";
import { Clock3, ChevronRight } from "lucide-react";
import Link from "next/link";
import { pretty, rs, state, useData } from "../services/api";

const active = new Set([
  "ORDER_PLACED",
  "ORDER_CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
]);
const time = (date) =>
  date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

export function Arrival({ order }) {
  const [now, setNow] = useState(Date.now);
  const pending = order.status === "ORDER_PLACED";
  const start =
    order.history.find((h) => h.status === "ORDER_CONFIRMED") ||
    order.history.find((h) => h.status === "ORDER_PLACED");
  const arrival =
    Date.parse(start?.createdAt || order.createdAt) + order.eta * 60000;
  const remaining = Math.ceil((arrival - now) / 60000);
  const running = active.has(order.status) && remaining > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [running]);
  if (!active.has(order.status)) return null;
  return (
    <div className="arrival">
      <Clock3 size={18} aria-hidden />
      <div>
        <strong>
          {running
            ? `Expected around ${time(new Date(arrival))} · ${remaining} min left`
            : "Waiting for an updated delivery time"}
        </strong>
        {pending && (
          <small>Estimate only · Awaiting restaurant confirmation</small>
        )}
      </div>
    </div>
  );
}

export default function RecentOrders() {
  const customer = state((s) => s.user?.role === "CUSTOMER");
  const { data, error } = useData(customer ? "/orders?page=1" : null);
  if (!customer || (!data?.length && !error)) return null;
  return (
    <section aria-label="Recent orders" className="recent-orders">
      <div className="between">
        <h2>Recent orders</h2>
        <Link href="/orders" className="orange">
          View all orders
        </Link>
      </div>
      {error && <p>{error}</p>}
      <div className="recent-list">
        {data?.slice(0, 3).map((o) => (
          <Link
            key={o.id}
            href={"/orders#order-" + o.id}
            className="box recent-card"
          >
            <div className="between">
              <strong>{o.restaurant.name}</strong>
              <ChevronRight size={18} />
            </div>
            <small>
              #{o.id.slice(-7)} ·{" "}
              {new Date(o.createdAt).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}{" "}
              · {rs(o.total)}
            </small>
            <b className="orange">{pretty(o.status)}</b>
            <Arrival order={o} />
            {active.has(o.status) && (
              <span>
                {o.partner
                  ? "Delivery partner · " + o.partner.user.name
                  : "Delivery partner pending"}
              </span>
            )}
            <strong>View delivery details →</strong>
          </Link>
        ))}
      </div>
    </section>
  );
}
