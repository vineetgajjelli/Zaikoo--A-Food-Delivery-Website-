"use client";
import { useState, useRef, useEffect } from "react";
import Showcase from "./Showcase";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  ArrowUp,
  ChevronDown,
  Utensils,
  Flame,
  LayoutGrid,
  ArrowRight,
  ArrowLeft,
  Clock3,
  Heart,
  Star,
  SlidersHorizontal,
  TicketPercent,
  Leaf,
} from "lucide-react";
import { Photo, Wait, Empty } from "./UI";
import { useData, state, rs, save } from "../services/api";
import { useRouter } from "next/navigation";
function Rail({ id, title, children }) {
  const ref = useRef();
  return (
    <section id={id}>
      <div className="between">
        <h2>{title}</h2>
        <div className="row">
          {[-1, 1].map((n) => (
            <button
              className="circle"
              key={n}
              aria-label={n === 1 ? "Next" : "Previous"}
              onClick={() =>
                ref.current.scrollBy({
                  left: n * ref.current.clientWidth * 0.7,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                })
              }
            >
              {n === 1 ? <ArrowRight /> : <ArrowLeft />}
            </button>
          ))}
        </div>
      </div>
      <div className="rail" ref={ref}>
        {children}
      </div>
    </section>
  );
}
export function Like({ id }) {
  const { favorites, user } = state(),
    liked = favorites.some((f) => f.restaurantId === id),
    router = useRouter();
  if (user && user.role !== "CUSTOMER") return null;
  return (
    <button
      aria-label="Favourite"
      aria-pressed={liked}
      className="circle heart"
      onClick={() =>
        !user
          ? router.push("/login")
          : save(
              "/favourites" + (liked ? "/" + id : ""),
              { restaurantId: id },
              liked ? "delete" : "post",
              liked ? "Removed" : "Added to favourites",
            )
      }
    >
      <Heart fill={liked ? "#fc6819" : "none"} />
    </button>
  );
}
function Card({ r }) {
  return (
    <motion.article
      className="card"
      whileHover={{ y: -5 }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
    >
      <Link href={"/restaurants/" + r.id}>
        <div className="cover">
          <Photo src={r.image} alt={r.name} />
          {(r.offer || !r.open) && (
            <strong>{r.open ? r.offer : "Closed"}</strong>
          )}
        </div>
        <div className="between">
          <h3>{r.name}</h3>
          <b className="rating">
            {r.rating.toFixed(1)} <Star fill="white" size={12} />
          </b>
        </div>
        <p>{r.cuisine}</p>
        <div className="row muted text-sm">
          <Clock3 size={15} />
          {r.eta}–{r.eta + 5} min · {r.distance} km · {rs(r.cost)} for two
        </div>
      </Link>
      <Like id={r.id} />
    </motion.article>
  );
}

function BrowseNav({ trending }) {
  const [active, setActive] = useState("cuisines");
  useEffect(() => {
    const sections = ["cuisines", "listing", "trending"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    function track() {
      const last = sections
        .filter(
          (el) => el.getBoundingClientRect().top <= window.innerHeight * 0.4,
        )
        .at(-1);
      const bottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 2;
      setActive(bottom ? sections.at(-1).id : last?.id || "cuisines");
    }
    track();
    window.addEventListener("scroll", track, { passive: true });
    return () => window.removeEventListener("scroll", track);
  }, [trending]);
  return (
    <nav className="browse row" aria-label="Explore food">
      {[
        ["cuisines", "Cuisines", LayoutGrid],
        ["listing", "Restaurants", Utensils],
        ...(trending ? [["trending", "Dishes", Flame]] : []),
      ].map(([id, label, Icon]) => (
        <a
          key={id}
          className="row"
          href={"#" + id}
          aria-current={active === id ? "location" : undefined}
        >
          <Icon size={17} />
          {label}
        </a>
      ))}
      <button
        className="circle"
        aria-label="Back to top"
        onClick={() => window.scrollTo({ top: 0 })}
      >
        <ArrowUp />
      </button>
    </nav>
  );
}

function MoreRestaurants({ url, page, total }) {
  const [show, setShow] = useState(false);
  const { data, error } = useData(show ? url + "&page=" + page : null);
  if ((page - 1) * 8 >= total) return null;
  if (!show || error)
    return (
      <div className="stack items-center mt-7">
        {error && <p role="alert">{error}</p>}
        <button className="btn secondary" onClick={() => setShow(!show)}>
          {error ? "Dismiss error" : "Show more restaurants"}
          <ChevronDown size={17} />
        </button>
        <small className="muted">
          {(page - 1) * 8} of {total} restaurants
        </small>
      </div>
    );
  if (!data) return <Wait />;
  return (
    <>
      <div className="grid4 mt-8">
        {data.list.map((r) => (
          <Card key={r.id} r={r} />
        ))}
      </div>
      <MoreRestaurants url={url} page={page + 1} total={data.total} />
    </>
  );
}
export default function Discover({ home, initial, query = "" }) {
  const { loc, user } = state();
  const [filter, change] = useState({}),
    [advanced, expand] = useState(false),
    [slide, select] = useState(0);
  const { data: info } = useData("/discover", initial?.info);
  const { data: past } = useData(user?.role === "CUSTOMER" ? "/orders" : null);
  const url =
    "/restaurants?" +
    new URLSearchParams({
      ...filter,
      q: query,
      lat: loc.lat,
      lng: loc.lng,
    });
  const { data, error } = useData(url, initial?.results);
  const update = (k, v) => {
    change({ ...filter, [k]: filter[k] === v ? "" : v });
  };
  const slides = [
    ["Big flavours.", "Fast delivery.", 18, "Pizza"],
    ["Local heroes.", "Made fresh.", 8, "Biryani"],
    ["Sweet treats.", "Delivered.", 4, "Desserts"],
  ];
  const [title, line, img, cat] = slides[slide];
  const category = info?.categories.find((c) => c.id === filter.category);
  const chips = [
    ["rating", "4.5", "Rated 4.5+"],
    ["time", "25", "Fast delivery"],
    ["veg", "1", "Veg only"],
    ["offers", "1", "Offers"],
    ["open", "1", "Open now"],
  ];
  return (
    <div className="stack home">
      {home && (
        <>
          <section className={"hero feature-" + slide}>
            <div className="copy">
              <span className="row badge">
                <TicketPercent size={17} />
                {info?.settings?.banner || "Hyderabad favourites"}
              </span>
              <motion.h1
                key={cat}
                aria-live="polite"
                initial={{ opacity: 0.6, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {title}
                <br />
                <em>{line}</em>
              </motion.h1>
              <Link className="btn" href={"/restaurants?q=" + cat}>
                Order now <ArrowRight size={18} />
              </Link>
            </div>
            <Showcase img={img} cat={cat} />
            <div className="features row">
              {slides.map((s, i) => (
                <button
                  key={i}
                  aria-label={"Show " + s[3]}
                  aria-pressed={slide === i}
                  className={i === slide ? "active" : ""}
                  onClick={() => select(i)}
                >
                  <img src={"/photos/" + s[2] + ".webp"} alt="" />
                  <span>{s[3]}</span>
                </button>
              ))}
            </div>
          </section>
          <BrowseNav trending={!!info?.popular.length} />
          <Rail id="cuisines" title="What’s on your mind?">
            {info?.categories.map((c) => (
              <button
                key={c.id}
                className={
                  "category " + (filter.category === c.id ? "selected" : "")
                }
                onClick={() => {
                  update("category", c.id);
                  document.getElementById("listing").scrollIntoView();
                }}
              >
                <Photo src={c.image} />
                {c.name}
              </button>
            ))}
          </Rail>
        </>
      )}
      <section id="listing">
        <div className="between">
          <h2>
            {query
              ? "Results for “" + query + "”"
              : category
                ? category.name + " near you"
                : "Restaurants near you"}
          </h2>
          {Object.values(filter).some(Boolean) && (
            <button
              className="orange"
              onClick={() => {
                change({});
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="row filters">
          <button
            aria-expanded={advanced}
            className={advanced ? "on" : ""}
            onClick={() => expand(!advanced)}
          >
            <SlidersHorizontal />
            Filters
          </button>
          <select
            aria-label="Sort by"
            value={filter.sort || ""}
            onChange={(e) => update("sort", e.target.value)}
          >
            <option value="">Sort by</option>
            <option value="rating">Top rated</option>
            <option value="distance">Nearest</option>
            <option value="cost">Lowest price</option>
            <option value="eta">Quickest</option>
          </select>
          {chips.map(([k, v, label]) => (
            <button
              aria-pressed={!!filter[k]}
              className={filter[k] ? "on" : ""}
              key={k}
              onClick={() => update(k, v)}
            >
              {k === "veg" && <Leaf color="green" />}
              {label}
            </button>
          ))}
        </div>
        {advanced && (
          <div className="row my-4">
            <select
              aria-label="Cuisine"
              value={filter.category || ""}
              onChange={(e) => update("category", e.target.value)}
            >
              <option value="">All cuisines</option>
              {info?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Budget"
              value={filter.price || ""}
              onChange={(e) => update("price", e.target.value)}
            >
              <option value="">Any price</option>
              <option value="25000">Under ₹251</option>
              <option value="35000">Under ₹351</option>
            </select>
          </div>
        )}
        {!data ? (
          <Wait error={error} />
        ) : data.total ? (
          <>
            <div className="grid4">
              {data.list.map((r) => (
                <Card key={r.id} r={r} />
              ))}
            </div>
            <MoreRestaurants key={url} url={url} page={2} total={data.total} />
          </>
        ) : (
          <Empty>No matches. Try a different area or filter.</Empty>
        )}
      </section>
      {info?.popular.length > 0 && (
        <Rail
          id="trending"
          title={past?.length ? "Picked for you" : "Trending dishes"}
        >
          {[...info.popular]
            .sort(
              (a, b) =>
                Number(past?.some((o) => o.restaurantId === b.restaurantId)) -
                Number(past?.some((o) => o.restaurantId === a.restaurantId)),
            )
            .map((d) => (
              <Link
                className="dish"
                href={"/restaurants/" + d.restaurantId}
                key={d.id}
              >
                <Photo src={d.image} />
                <h3>{d.name}</h3>
                {rs(d.price)}
              </Link>
            ))}
        </Rail>
      )}
    </div>
  );
}
