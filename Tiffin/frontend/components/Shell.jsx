"use client";
import { MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  MapPin,
  ChevronDown,
  Search,
  ShoppingBag,
  Sun,
  Moon,
  Bell,
  UserRound,
  LocateFixed,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  state,
  set,
  toast,
  request,
  refresh,
  locate,
  useData,
  dashboard,
  save,
} from "../services/api";
import { io } from "socket.io-client";
export default function Shell({ children }) {
  const { user, loc, theme, rev, cart, messages, msg } = state(),
    path = usePathname(),
    router = useRouter();
  const [panel, show] = useState(""),
    [q, type] = useState(""),
    [term, search] = useState(""),
    [recent, history] = useState([]);
  const { data } = useData(
    term
      ? "/restaurants?q=" +
          encodeURIComponent(term) +
          "&lat=" +
          loc.lat +
          "&lng=" +
          loc.lng
      : null,
  );
  useEffect(() => {
    set({
      theme: localStorage.theme || "",
      loc: JSON.parse(localStorage.loc || "null") || loc,
    });
    history(JSON.parse(localStorage.recent || "[]"));
  }, []);
  useEffect(() => {
    document.documentElement.className = theme;
  }, [theme]);
  useEffect(() => {
    show("");
    type("");
  }, [path]);
  useEffect(() => {
    const t = setTimeout(() => search(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    let live = true;
    request("/me")
      .then(async (u) => {
        if (!live) return;
        set({ user: u });
        const [messages, cart, favorites] = await Promise.all([
          request("/notifications"),
          u.role === "CUSTOMER" ? request("/cart") : null,
          u.role === "CUSTOMER" ? request("/favourites") : [],
        ]);
        if (live) set({ messages, cart: cart?.cartItem || [], favorites });
      })
      .catch(() => {
        if (live) set({ user: null });
      });
    return () => {
      live = false;
    };
  }, [rev]);
  useEffect(() => {
    if (!user) return;
    const s = io(process.env.NEXT_PUBLIC_SOCKET_URL, { withCredentials: true });
    let t;
    s.onAny(() => {
      clearTimeout(t);
      t = setTimeout(refresh, 150);
    });
    s.on("connect", refresh);
    s.on("disconnect", (reason) => {
      if (reason === "io server disconnect")
        request("/me")
          .then(() => s.connect())
          .catch(() => {});
    });
    const poll = setInterval(() => {
      if (!document.hidden) refresh();
    }, 45000);
    return () => {
      clearInterval(poll);
      clearTimeout(t);
      s.disconnect();
    };
  }, [user?.id]);
  function go(v) {
    if (!v.trim()) return;
    const a = [v, ...recent.filter((x) => x !== v)].slice(0, 5);
    localStorage.recent = JSON.stringify(a);
    history(a);
    show("");
    router.push("/restaurants?q=" + encodeURIComponent(v));
  }
  return (
    <MotionConfig reducedMotion="user">
      <div
        onKeyDown={(e) => {
          if (e.key === "Escape") show("");
        }}
      >
        {panel && <div className="shade" onClick={() => show("")} />}
        <header>
          <nav className="wrap row">
            <Link className="brand row" href="/">
              <img src="/icon.svg" width="48" height="48" alt="" />
              Zaikoo
            </Link>
            <button className="row place" onClick={() => show("place")}>
              <MapPin size={19} className="orange" />
              {loc.label}
              <ChevronDown size={15} />
            </button>
            <form
              className="search row"
              onSubmit={(e) => {
                e.preventDefault();
                go(q);
              }}
            >
              <Search size={20} />
              <input
                aria-label="Search"
                value={q}
                onFocus={() => show("search")}
                onChange={(e) => {
                  type(e.target.value);
                  show("search");
                }}
                placeholder="Search restaurants or dishes"
              />
            </form>
            <button
              aria-label="Toggle theme"
              className="icon"
              onClick={() => {
                localStorage.theme = theme ? "" : "dark";
                set({ theme: localStorage.theme });
              }}
            >
              {theme ? <Sun /> : <Moon />}
            </button>
            {user ? (
              <>
                <button
                  aria-label="Notifications"
                  className="icon relative"
                  onClick={() => show("messages")}
                >
                  <Bell />
                  {messages.some((n) => !n.read) && <i />}
                </button>
                {user.role === "CUSTOMER" && (
                  <Link href="/orders" className="orange">
                    Orders
                  </Link>
                )}
                <Link aria-label="Profile" href="/profile" className="row">
                  <UserRound />
                  <span className="wide">{user.name.split(" ")[0]}</span>
                </Link>
              </>
            ) : (
              <Link href="/login">Log in</Link>
            )}
            {!user || user.role === "CUSTOMER" ? (
              <Link className="btn bag" href="/cart">
                <ShoppingBag size={18} />
                Cart <b>{cart.reduce((v, i) => v + i.qty, 0)}</b>
              </Link>
            ) : (
              <Link className="btn" href={dashboard[user.role]}>
                Dashboard
              </Link>
            )}
            {panel && (
              <motion.section
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="popup box stack"
              >
                <button
                  aria-label="Close"
                  className="close"
                  onClick={() => show("")}
                >
                  <X />
                </button>
                {panel === "search" ? (
                  <>
                    <h3>
                      {q
                        ? "Search results"
                        : recent.length
                          ? "Recent searches"
                          : "Popular searches"}
                    </h3>
                    {q ? (
                      <>
                        {data?.list.slice(0, 5).map((r) => (
                          <Link
                            key={r.id}
                            href={"/restaurants/" + r.id}
                            onClick={() => show("")}
                          >
                            {r.name} · {r.cuisine}
                          </Link>
                        ))}
                        <button onClick={() => go(q)}>Search for “{q}”</button>
                      </>
                    ) : (
                      (recent.length
                        ? recent
                        : ["Biryani", "Pizza", "Dosa"]
                      ).map((v) => (
                        <button key={v} onClick={() => go(v)}>
                          {v}
                        </button>
                      ))
                    )}
                  </>
                ) : panel === "place" ? (
                  <>
                    <h3>Deliver to</h3>
                    {[
                      ["Banjara Hills", 17.4126, 78.4347],
                      ["Jubilee Hills", 17.432, 78.407],
                      ["HITEC City", 17.445, 78.378],
                      ["Charminar", 17.361, 78.474],
                    ].map(([label, lat, lng]) => (
                      <button
                        key={label}
                        onClick={() => {
                          locate({ label, lat, lng });
                          show("");
                        }}
                      >
                        {label}, Hyderabad
                      </button>
                    ))}
                    <button
                      className="row orange"
                      onClick={() =>
                        navigator.geolocation.getCurrentPosition(
                          ({ coords: c }) => {
                            locate({
                              label: "My location",
                              lat: c.latitude,
                              lng: c.longitude,
                            });
                            show("");
                          },
                          () => toast("Location unavailable. Choose an area."),
                        )
                      }
                    >
                      <LocateFixed />
                      Use my location
                    </button>
                  </>
                ) : (
                  <>
                    <h3>Notifications</h3>
                    <button
                      onClick={() => save("/notifications/read", {}, "patch")}
                    >
                      Mark all read
                    </button>
                    {!messages.length
                      ? "No notifications yet"
                      : messages.map((n) => (
                          <p
                            key={n.id}
                            className={n.read ? "muted" : "font-bold"}
                          >
                            {n.text}
                          </p>
                        ))}
                  </>
                )}
              </motion.section>
            )}
          </nav>
        </header>
        <motion.main
          key={path}
          initial={{ y: 6 }}
          animate={{ y: 0 }}
          className="wrap"
        >
          {children}
        </motion.main>
        <footer>
          <div className="wrap row flex-wrap">
            <strong>Zaikoo · Hyderabad</strong>
            <Link href="/support">Support & contact</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            {!user && <Link href="/register">Create account</Link>}
          </div>
        </footer>
        {msg && (
          <div role="status" className="toast">
            {msg}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
