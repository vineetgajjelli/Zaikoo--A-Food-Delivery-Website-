"use client";
import { useParams } from "next/navigation";
import { state, useData, save, rs, form } from "../../../services/api";
import { Photo, Wait } from "../../../components/UI";
import { Like } from "../../../components/Discover";
import { useState } from "react";
export default function Menu() {
  const { id } = useParams(),
    { data: r, error } = useData("/restaurants/" + id),
    { user, cart } = state(),
    [q, type] = useState(""),
    [veg, toggle] = useState(false);
  if (!r) return <Wait error={error} />;
  return (
    <div className="narrow stack">
      <div className="box between">
        <div>
          <h1>{r.name}</h1>
          {r.cuisine} · ★ {r.rating} · {r.open ? r.eta + " min" : "Closed"}
          <p>{r.line}</p>
        </div>
        <Like id={id} />
      </div>
      <div className="row">
        <input
          placeholder="Search the menu"
          onChange={(e) => type(e.target.value)}
        />
        <button className="btn secondary" onClick={() => toggle(!veg)}>
          {veg ? "Show all" : "Vegetarian"}
        </button>
        <a className="btn" href="/cart">
          Cart ({cart.length})
        </a>
      </div>
      {r.menuItem
        .filter(
          (i) =>
            (!veg || i.veg) && i.name.toLowerCase().includes(q.toLowerCase()),
        )
        .map((i) => (
          <form
            className="box between"
            key={i.id}
            onSubmit={(e) => {
              const d = form(e);
              if (!user)
                return location.assign("/login?next=" + location.pathname);
              const replace = !!cart.length && cart[0].item.restaurantId !== id;
              if (!replace || confirm("Replace your current cart?"))
                save(
                  "/cart/items",
                  { ...d, itemId: i.id, replace },
                  "post",
                  "Added to cart",
                );
            }}
          >
            <div className="stack">
              <small>
                {i.veg ? "Vegetarian" : "Non-veg"} · {i.category.name}
              </small>
              <h3>{i.name}</h3>
              <p>{i.description}</p>
              <strong>
                {rs(Math.round((i.price * (100 - i.discount)) / 100))}{" "}
                {i.discount > 0 && i.discount + "% off"}
              </strong>
              {!!i.option.length && (
                <select name="optionId">
                  <option value="">Standard</option>
                  {i.option.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} + {rs(o.price)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="stack">
              <Photo className="thumb" src={i.image} />
              <button className="btn" disabled={!i.available || !r.open}>
                {i.available ? "Add" : "Sold out"}
              </button>
            </div>
          </form>
        ))}
      <h2>Reviews</h2>
      {r.review.map((x) => (
        <p key={x.id}>
          {x.user.name} · ★ {x.stars} · {x.text}
        </p>
      ))}
    </div>
  );
}
