"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { request, toast, dashboard } from "../../services/api";
export default function Login() {
  const signup = usePathname() === "/register",
    [mode, set] = useState(signup ? "register" : "login"),
    [notice, setNotice] = useState(""),
    {
      register,
      handleSubmit,
      formState: { isSubmitting },
    } = useForm({ shouldUnregister: true });
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.has("verify")) set("verify-email");
    if (p.has("reset")) set("reset-password");
  }, []);
  async function submit(data) {
    setNotice("");
    try {
      const p = new URLSearchParams(location.search);
      const resend = mode === "resend";
      const result = await request(
        "/auth/" + (resend ? "forgot-password" : mode),
        "post",
        {
          ...data,
          verificationOnly: resend,
          token: p.get("verify") || p.get("reset") || undefined,
        },
      );
      if (mode === "login") {
        const u = await request("/me"),
          next = p.get("next");
        location.replace(
          u.role === "CUSTOMER"
            ? /^\/[a-z0-9/-]+$/i.test(next)
              ? next
              : "/"
            : dashboard[u.role],
        );
        return;
      }
      if (result.message) setNotice(result.message);
      else toast("Success. Sign in now.");
      set("login");
    } catch (e) {
      toast(e.message);
    }
  }
  return (
    <form className="box narrow stack" onSubmit={handleSubmit(submit)}>
      <h1>
        {
          {
            register: "Create account",
            resend: "Resend verification link",
            login: "Sign in",
            "forgot-password": "Recover account",
            "reset-password": "Choose a password",
            "verify-email": "Confirm email",
          }[mode]
        }
      </h1>
      {notice && <p role="status">{notice}</p>}
      {mode === "register" && (
        <>
          <input required placeholder="Full name" {...register("name")} />
          <select {...register("role")}>
            <option value="CUSTOMER">Customer</option>
            <option value="RESTAURANT_OWNER">Restaurant owner</option>
            <option value="DELIVERY_PARTNER">Delivery partner</option>
          </select>
        </>
      )}
      {!["verify-email", "reset-password"].includes(mode) && (
        <input
          required
          type="email"
          placeholder="Email"
          {...register("email")}
        />
      )}
      {!["verify-email", "forgot-password", "resend"].includes(mode) && (
        <input
          required
          type="password"
          placeholder="Password"
          {...register("password")}
        />
      )}
      <button className="btn" disabled={isSubmitting}>
        {mode === "resend" ? "Send verification link" : "Continue"}
      </button>
      {["login", "register"].includes(mode) && (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setNotice("");
            set("resend");
          }}
        >
          Resend verification link
        </button>
      )}
      {mode === "login" ? (
        <>
          <button
            type="button"
            onClick={() => {
              setNotice("");
              set("forgot-password");
            }}
          >
            Forgot password?
          </button>
          <a href="/register">Create an account</a>
        </>
      ) : (
        <a href="/login">Back to sign in</a>
      )}
    </form>
  );
}
