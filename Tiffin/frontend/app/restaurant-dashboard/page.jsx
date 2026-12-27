"use client";
import Editor from "../../components/Editor";
import { Guard } from "../../components/UI";
import { useData, save } from "../../services/api";
import Orders from "../orders/page";
const shop = "name image cuisine line lat lng radius eta cost open start end",
  dish =
    "name image description price discount veg available categoryId option";
export default function Page() {
  return (
    <Guard role="RESTAURANT_OWNER">
      <Kitchen />
      <Orders />
    </Guard>
  );
}
function Kitchen() {
  const { data = [] } = useData("/owner");
  return (
    <div className="narrow stack">
      <h1>My kitchens</h1>
      <Editor url="/restaurants" title="Add restaurant" fields={shop} />
      {data.map((r) => (
        <details key={r.id}>
          <summary>
            {r.name} · {r.approved ? "Approved" : "Pending"}
          </summary>
          <Editor
            title="Restaurant settings"
            url="/restaurants"
            fields={shop}
            row={r}
          />
          <Editor
            title="New dish"
            fields={dish}
            url="/menu-items"
            extra={{ restaurantId: r.id }}
          />
          {r.menuItem.map((i) => (
            <div key={i.id}>
              <Editor title={i.name} fields={dish} url="/menu-items" row={i} />
              <button
                onClick={() =>
                  confirm("Archive " + i.name + "?") &&
                  save("/menu-items/" + i.id, {}, "delete")
                }
              >
                Archive
              </button>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
