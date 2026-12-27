"use client";
import { Guard } from "../../components/UI";
import { state, save, rs, useData } from "../../services/api";
import Orders from "../orders/page";
export default function Page() {
  return (
    <Guard role="DELIVERY_PARTNER">
      <Jobs />
      <Orders />
    </Guard>
  );
}
function Jobs() {
  const online = state((s) => s.user.deliveryPartner.online),
    { data: jobs = [] } = useData("/delivery/assignments"),
    { data: pay = [] } = useData("/delivery/earnings");
  return (
    <div className="narrow stack">
      <h1>Earnings · {rs(pay.reduce((s, x) => s + x.amount, 0))}</h1>
      <button
        className="btn"
        onClick={() =>
          save("/delivery/availability", { online: !online }, "patch")
        }
      >
        {online ? "Go offline" : "Go online"}
      </button>
      {jobs.map((j) => (
        <div className="box between" key={j.id}>
          {j.restaurant.name} · {j.distance} km · {rs(j.fee)}
          {["accept", "reject"].map((a) => (
            <button
              key={a}
              onClick={() => save("/delivery/assignments/" + j.id + "/" + a)}
            >
              {a}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
