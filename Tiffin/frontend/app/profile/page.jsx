"use client";
import { Guard, Upload } from "../../components/UI";
import { state, save, form, dashboard, request } from "../../services/api";
import { Addresses } from "../cart/page";
export default function Profile() {
  return (
    <Guard>
      <Account />
    </Guard>
  );
}
function Account() {
  const { user: u, favorites } = state();
  return (
    <div className="stack narrow">
      <div className="between">
        <h1>{u.name}</h1>
        <a href={dashboard[u.role]}>Dashboard</a>
        <button
          onClick={async () => {
            await request("/auth/logout", "post");
            location.assign("/");
          }}
        >
          Sign out
        </button>
      </div>
      <form
        className="box stack"
        onSubmit={(e) => {
          const d = form(e);
          save(
            "/me",
            { name: d.name, phone: d.phone || undefined, notify: !!d.notify },
            "patch",
          );
        }}
      >
        <input name="name" defaultValue={u.name} />
        <input name="phone" placeholder="Phone" defaultValue={u.phone} />
        <Upload onChange={(photo) => save("/me", { photo }, "patch")} />
        <label>
          <input type="checkbox" name="notify" defaultChecked={u.notify} />{" "}
          Notifications
        </label>
        <button className="btn">Save profile</button>
      </form>
      <form className="box stack" onSubmit={(e) => save("/password", form(e))}>
        <input type="password" name="current" placeholder="Current password" />
        <input
          type="password"
          name="password"
          placeholder="New password (10+ characters)"
        />
        <button>Update password</button>
      </form>
      {u.role === "CUSTOMER" && (
        <>
          <Addresses />
          <h2>Favourites</h2>
          {favorites.map((x) => (
            <a key={x.id} href={"/restaurants/" + x.restaurantId}>
              {x.restaurant.name}
            </a>
          ))}
        </>
      )}
      <a href="/support">Contact support</a>
      <button
        onClick={() =>
          confirm("Request account deletion?") &&
          save("/me", { deletion: true }, "patch")
        }
      >
        Request account deletion
      </button>
    </div>
  );
}
