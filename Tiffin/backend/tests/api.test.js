const { parseEnv } = require("node:util");
const env = parseEnv(require("fs").readFileSync("backend/.env", "utf8"));
const api = require("supertest")("http://localhost:4000/api/v1");
test("anonymous carts require authentication", () =>
  api.get("/cart").expect(401));
test("mutations require a custom header", () =>
  api.post("/auth/login").send({}).expect(403));
test("discovery contains seeded menus", async () => {
  const r = await api.get("/restaurants").expect(200);
  expect(r.body.total).toBeGreaterThanOrEqual(15);
  const d = await api.get("/restaurants/" + r.body.list[0].id).expect(200);
  expect(d.body.menuItem.length).toBeGreaterThan(0);
});
test("customers cannot read admin records", async () => {
  const r = await api
    .post("/auth/login")
    .set("X-Tiffin", "1")
    .send({ email: "customer@tiffin.test", password: env.DEMO_PASSWORD })
    .expect(200);
  const cookies = r.headers["set-cookie"]
    .map((v) => v.split(";")[0])
    .join("; ");
  await api.get("/me").set("Cookie", cookies).expect(200);
  await api.get("/admin/users").set("Cookie", cookies).expect(403);
  await api
    .post("/auth/logout")
    .set("Cookie", cookies)
    .set("X-Tiffin", "1")
    .send({})
    .expect(200);
  await api.get("/me").set("Cookie", cookies).expect(401);
});
