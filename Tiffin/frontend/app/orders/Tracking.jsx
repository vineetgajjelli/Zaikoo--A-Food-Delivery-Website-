"use client";
import { useEffect, useState } from "react";
import { Bike, Store, House } from "lucide-react";

function point(place) {
  return Number.isFinite(place?.lat) && Number.isFinite(place?.lng)
    ? [place.lat, place.lng]
    : null;
}

function Preview({ names, index }) {
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      setSeconds(Math.min(30, elapsed));
      if (elapsed >= 30) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [running]);
  const progress = Math.max(0, (seconds - 6) / 24);
  return (
    <div
      style={{
        background: "#fff5ea",
        color: "#54270e",
        padding: 16,
        borderRadius: 14,
      }}
    >
      <strong>Delivery preview · Simulation only</strong>
      {running ? (
        <>
          <p aria-live="polite">
            {names[index % names.length]} ·{" "}
            {seconds < 3
              ? "Heading to the restaurant"
              : seconds < 6
                ? "Picking up your order"
                : seconds < 30
                  ? "On the way"
                  : "Arrived at the destination"}
          </p>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              margin: "24px 0",
            }}
          >
            <Store aria-label="Restaurant" />
            <div
              role="progressbar"
              aria-label="Simulated journey"
              aria-valuenow={Math.round(progress * 100)}
              style={{
                position: "relative",
                flex: 1,
                height: 5,
                background: "#ecd5be",
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  height: "100%",
                  background: "#d94710",
                  width: progress * 100 + "%",
                  transition: "width 1s linear",
                }}
              />
              <Bike
                size={30}
                style={{
                  position: "absolute",
                  top: -14,
                  left: progress * 100 + "%",
                  transform: "translateX(-50%)",
                  transition: "left 1s linear",
                  background: "#fff5ea",
                }}
              />
            </div>
            <House aria-label="Destination" />
          </div>
        </>
      ) : (
        <p>Demo partners · {names.join(", ")}</p>
      )}
      <button
        type="button"
        onClick={() => {
          setSeconds(0);
          setRunning(!running);
        }}
      >
        {running ? "Close preview" : "Preview a 30-second delivery"}
      </button>
    </div>
  );
}

export default function Tracking({ order, fleet, index }) {
  const { partner, location, status } = order;
  const [expired, setExpired] = useState(null);
  const timestamp = location?.updatedAt;
  const expires = Date.parse(timestamp) + 60000;
  useEffect(() => {
    if (!timestamp) return;
    const timer = setTimeout(
      () => setExpired(timestamp),
      Math.max(0, expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [timestamp, expires]);
  const rider =
    partner && expired !== timestamp && expires > Date.now()
      ? point(location)
      : null;
  const pickup = point(order.restaurant),
    drop = point(order);
  const target = rider || drop || pickup;
  return (
    <section className="stack" aria-label="Delivery tracking">
      <div className="between">
        <strong>
          {partner
            ? "Delivery partner · " + partner.user.name
            : "Delivery partner pending"}
        </strong>
        {partner?.user.phone && (
          <a href={"tel:" + partner.user.phone}>Call partner</a>
        )}
      </div>
      <p aria-live="polite">
        {rider
          ? "Location updated at " + new Date(timestamp).toLocaleTimeString()
          : partner
            ? "Waiting for your partner to share a fresh GPS location."
            : status === "READY_FOR_PICKUP"
              ? "Your order is ready. Waiting for a delivery partner to accept."
              : status === "ORDER_PLACED"
                ? "Waiting for restaurant confirmation. Partners can accept once the order is ready for pickup."
                : "Partners can accept once the restaurant marks your order ready for pickup."}
      </p>
      {!partner && fleet && (
        <small>
          {fleet.available === 0
            ? "No delivery partners are available right now."
            : "Available delivery partners: " + fleet.available}
        </small>
      )}
      {!partner && fleet?.demo?.length > 0 && (
        <Preview names={fleet.demo} index={index} />
      )}
      {target && (
        <a
          className="btn"
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(target.join(","))
          }
          target="_blank"
          rel="noreferrer"
        >
          Open{" "}
          {rider
            ? "partner location"
            : drop
              ? "delivery destination"
              : "restaurant"}{" "}
          in Google Maps
        </a>
      )}
    </section>
  );
}
