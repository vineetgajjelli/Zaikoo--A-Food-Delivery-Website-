"use client";
import Editor from "../../components/Editor";
import { Guard } from "../../components/UI";
import { useData, save, pretty } from "../../services/api";
import Orders from "../orders/page";
import { useState } from "react";
export default function Page() {
  return (
    <Guard role="ADMIN">
      <Admin />
    </Guard>
  );
}
function Admin() {
  const [tab, set] = useState("dashboard"),
    [page, move] = useState(1),
    url = "/admin/" + tab,
    { data, error } = useData(url + "?page=" + page),
    info = useData("/discover").data;
  return (
    <section className="narrow stack">
      <h1>Administration</h1>
      <select
        value={tab}
        onChange={(e) => {
          set(e.target.value);
          move(1);
        }}
      >
        {"dashboard users restaurants payments reviews support coupons audit"
          .split(" ")
          .map((k) => (
            <option key={k} value={k}>
              {pretty(k)}
            </option>
          ))}
      </select>
      {tab === "dashboard" && (
        <>
          <Editor
            url="/admin/categories"
            title="New category"
            fields="name image"
          />
          {info && (
            <Editor
              url="/admin/settings"
              title="Settings"
              patch
              fields="banner commission fee"
              row={info.settings || {}}
            />
          )}
        </>
      )}
      {tab === "coupons" && (
        <Editor
          url={url}
          fields="code cap minimum percent limit"
          title="Create coupon"
        />
      )}
      {error ||
        (!Array.isArray(data) ? (
          <pre className="box">{JSON.stringify(data, null, 2)}</pre>
        ) : (
          data.map((x) => {
            const p = url + "/" + x.id;
            return (
              <div className="stack box" key={x.id}>
                <b>{x.name || x.code || x.text || x.status || x.action}</b>
                <details>
                  <summary>Details</summary>
                  <pre>{JSON.stringify(x, null, 2)}</pre>
                </details>
                {tab === "users" && (
                  <div className="row">
                    {["ACTIVE", "SUSPENDED", "REJECTED"].map((state) => (
                      <button
                        key={state}
                        onClick={() => save(p + "/status", { state }, "patch")}
                      >
                        {pretty(state)}
                      </button>
                    ))}
                  </div>
                )}
                {tab === "restaurants" && (
                  <button
                    onClick={() =>
                      save(p + "/approve", { approved: !x.approved }, "patch")
                    }
                  >
                    {x.approved ? "Disable" : "Approve"}
                  </button>
                )}
                {tab === "support" && (
                  <button
                    onClick={() =>
                      save(p, { reply: prompt("Response") }, "patch")
                    }
                  >
                    Reply
                  </button>
                )}
                {tab === "reviews" && (
                  <button onClick={() => save(p, {}, "delete")}>
                    Remove review
                  </button>
                )}
                {tab === "coupons" && (
                  <button
                    onClick={() => save(p, { active: !x.active }, "patch")}
                  >
                    {x.active ? "Deactivate" : "Activate"}
                  </button>
                )}
                {tab === "payments" && (
                  <button
                    onClick={() =>
                      confirm("Refund payment?") &&
                      save("/payments/" + x.id + "/refund")
                    }
                  >
                    Refund
                  </button>
                )}
              </div>
            );
          })
        ))}
      <div className="between">
        <button disabled={page === 1} onClick={() => move(page - 1)}>
          Previous
        </button>
        <button disabled={data?.length !== 100} onClick={() => move(page + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
