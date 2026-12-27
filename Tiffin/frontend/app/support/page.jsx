"use client";
import { Guard } from "../../components/UI";
import { useData, save, form } from "../../services/api";
export default function Support() {
  return (
    <Guard>
      <Tickets />
    </Guard>
  );
}
function Tickets() {
  const { data = [] } = useData("/support");
  return (
    <section className="stack narrow">
      <h1>Support</h1>
      <form className="stack" onSubmit={(e) => save("/support", form(e))}>
        <textarea required name="text" placeholder="How can we help?" />
        <button className="btn">Send request</button>
      </form>
      {data.map((t) => (
        <div className="box" key={t.id}>
          {t.text}
          <p>{t.reply || "Awaiting reply"}</p>
        </div>
      ))}
    </section>
  );
}
