"use client";
import { save, form, useData, toast } from "../services/api";
import { Upload } from "./UI";
import { useState } from "react";
export default function Editor({
  url,
  title,
  fields,
  row = {},
  extra = {},
  patch = false,
}) {
  const { data } = useData(fields.includes("categoryId") ? "/discover" : null),
    [image, set] = useState(row.image || "/photos/1.webp");
  return (
    <details className="box">
      <summary>{title}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          const d = form(e);
          for (const k of fields.split(" ")) {
            if (typeof defaults[k] === "number") d[k] = Number(d[k]);
            if (typeof defaults[k] === "boolean") d[k] = !!d[k];
          }
          if (d.option)
            try {
              d.option = JSON.parse(d.option);
            } catch {
              return toast("Use JSON for options");
            }
          save(
            url + (row.id && !patch ? "/" + row.id : ""),
            { ...d, ...extra },
            row.id || patch ? "patch" : "post",
          );
        }}
      >
        <small>Prices in paise · Hours in minutes after midnight</small>
        {fields.split(" ").map((k) => {
          const value = row[k] ?? row.hours?.[k] ?? defaults[k] ?? "";
          return (
            <label key={k}>
              {k}
              {k === "categoryId" ? (
                <select name={k} defaultValue={value}>
                  {data?.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : k === "image" ? (
                <>
                  <input
                    name={k}
                    value={image}
                    onChange={(e) => set(e.target.value)}
                  />
                  <Upload onChange={set} />
                </>
              ) : typeof value === "boolean" ? (
                <input type="checkbox" name={k} defaultChecked={value} />
              ) : (
                <input
                  required
                  name={k}
                  type={typeof value === "number" ? "number" : "text"}
                  step="any"
                  defaultValue={
                    k === "option"
                      ? JSON.stringify(
                          value.map(({ name, price }) => ({ name, price })),
                        )
                      : value
                  }
                />
              )}
            </label>
          );
        })}
        <button className="btn">Save</button>
      </form>
    </details>
  );
}
const defaults = {
  option: [],
  price: 15000,
  discount: 0,
  veg: true,
  available: true,
  open: true,
  start: 0,
  end: 1440,
  lat: 17.4126,
  lng: 78.4347,
  radius: 10,
  eta: 25,
  cost: 30000,
  fee: 3000,
  cap: 10000,
  commission: 12,
  minimum: 20000,
  limit: 100,
  percent: 20,
};
