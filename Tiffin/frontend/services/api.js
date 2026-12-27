"use client";
import axios from "axios";
import { create } from "zustand";
import { useState, useEffect } from "react";
export const state = create(() => ({
  user: undefined,
  cart: [],
  favorites: [],
  messages: [],
  rev: 0,
  theme: "",
  loc: { label: "Banjara Hills", lat: 17.4126, lng: 78.4347 },
}));
export const set = state.setState;
export const refresh = () => set((s) => ({ rev: s.rev + 1 }));
let timer, renew;
export function toast(msg) {
  set({ msg });
  clearTimeout(timer);
  timer = setTimeout(() => set({ msg: "" }), 4000);
}
const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true,
  headers: { "X-Tiffin": "1" },
  timeout: 20000,
});
export async function request(url, method = "get", data) {
  try {
    return (await api({ url, method, data })).data;
  } catch (e) {
    if (e.response?.status === 401 && !url.startsWith("/auth")) {
      try {
        renew ??= api.post("/auth/refresh").finally(() => (renew = null));
        await renew;
      } catch {
        set({ user: null, cart: [], messages: [], favorites: [] });
        throw Error("Please sign in");
      }
      return (await api({ url, method, data })).data;
    }
    throw Error(e.response?.data?.error || "Connection failed. Please retry.");
  }
}
export async function act(work, message) {
  try {
    const result = await work();
    refresh();
    if (message) toast(message);
    return result;
  } catch (e) {
    toast(e.message);
  }
}
export const save = (url, data = {}, method = "post", msg = "Saved") =>
  act(() => request(url, method, data), msg);
export function useData(path, initial) {
  const rev = state((s) => s.rev);
  const [value, update] = useState({ data: initial, path });
  useEffect(() => {
    if (!path) return;
    let live = true;
    request(path)
      .then((data) => {
        if (live) update({ data, path });
      })
      .catch((e) => {
        if (live) update({ error: e.message, path });
      });
    return () => {
      live = false;
    };
  }, [path, rev]);
  return value.path === path ? value : {};
}
export const rs = (n) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const form = (e) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
};
export const dashboard = {
  CUSTOMER: "/orders",
  RESTAURANT_OWNER: "/restaurant-dashboard",
  DELIVERY_PARTNER: "/delivery-dashboard",
  ADMIN: "/admin-dashboard",
};
export function locate(loc) {
  localStorage.setItem("loc", JSON.stringify(loc));
  set({ loc });
}
export const pretty = (s) =>
  s
    ?.replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (x) => x.toUpperCase());
