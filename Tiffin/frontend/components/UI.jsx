"use client";
import Image from "next/image";
import { state, request, toast, dashboard } from "../services/api";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function Photo({ src, alt = "", className = "" }) {
  return src ? (
    <Image
      width={720}
      height={480}
      src={src}
      alt={alt}
      className={className}
      sizes="(max-width:600px) 90vw, 360px"
    />
  ) : null;
}
export function Wait({ error }) {
  return error ? (
    <p className="box">{error}</p>
  ) : (
    <div className="skeleton" aria-label="Loading" />
  );
}
export function Guard({ children, role }) {
  const user = state((s) => s.user),
    router = useRouter();
  useEffect(() => {
    if (user === null)
      router.replace("/login?next=" + encodeURIComponent(location.pathname));
    else if (user && role && role !== user.role)
      router.replace(dashboard[user.role]);
  }, [user, role]);
  return user && (!role || role === user.role) ? children : <Wait />;
}
export function Upload({ onChange }) {
  return (
    <label>
      Upload photo
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const data = new FormData();
          data.append("file", e.target.files[0]);
          try {
            onChange((await request("/upload", "post", data)).url);
            toast("Photo uploaded. Save changes.");
          } catch (e) {
            toast(e.message);
          }
        }}
      />
    </label>
  );
}
export function Empty({ children }) {
  return <div className="box muted">{children}</div>;
}
