require("dotenv").config();
const express = require("express"),
  app = express(),
  server = require("http").createServer(app),
  E = process.env,
  prod = E.NODE_ENV === "production";
const db = new (require("@prisma/client").PrismaClient)(),
  redis = require("redis").createClient({ url: E.REDIS_URL }),
  { z } = require("zod"),
  bcrypt = require("bcrypt"),
  jwt = require("jsonwebtoken"),
  crypto = require("crypto");
const origin = E.FRONTEND_URL,
  io = new (require("socket.io").Server)(server, {
    cors: { origin, credentials: true },
  });
const roles = ["CUSTOMER", "RESTAURANT_OWNER", "DELIVERY_PARTNER", "ADMIN"],
  [C, O, D, A] = roles;
const tx = (fn) =>
  db.$transaction(fn, { isolationLevel: "Serializable", timeout: 12000 });
const str = z.string().trim().min(1).max(350),
  hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
function check(ok, msg = "Access denied", status = 403) {
  if (!ok) throw Object.assign(Error(msg), { status });
}
for (const k of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"])
  check(E[k]?.length >= 32, "Run npm run setup");
if (prod)
  check(!E.DEMO_PASSWORD && E.SMTP_HOST && origin.startsWith("https://"));
const options = { sameSite: "lax", httpOnly: true, secure: prod, path: "/" },
  claims = { issuer: "tiffin", audience: "tiffin-web" };
function decode(s, type = "ACCESS") {
  try {
    return jwt.verify(s, E["JWT_" + type + "_SECRET"], {
      ...claims,
      algorithms: ["HS256"],
    });
  } catch {
    check(false, "Please sign in", 401);
  }
}
async function identify(token) {
  const { sub, sid } = decode(token);
  const session = await db.refreshToken.findFirst({
    where: { id: sid, userId: sub, expires: { gt: new Date() } },
    include: {
      user: { include: { restaurantOwner: true, deliveryPartner: true } },
    },
  });
  check(session?.user.state === "ACTIVE", "Please sign in", 401);
  const { password, ...user } = session.user;
  return user;
}
async function login(t, id, res) {
  const sid = crypto.randomUUID();
  for (const k of ["REFRESH", "ACCESS"]) {
    const token = jwt.sign({ sid }, E["JWT_" + k + "_SECRET"], {
      ...claims,
      subject: id,
      expiresIn: E["JWT_" + k + "_EXPIRY"],
    });
    const expires = new Date(jwt.decode(token).exp * 1000);
    if (k === "REFRESH")
      await t.refreshToken.create({
        data: { id: sid, userId: id, hash: hash(token), expires },
      });
    res.cookie(k, token, { ...options, expires });
  }
  return { ok: true };
}
io.use(async (s, next) => {
  try {
    s.user = await identify(
      s.handshake.headers.cookie?.match(/(?:^|; )ACCESS=([^;]+)/)?.[1],
    );
    next();
  } catch {
    next(Error("Unauthorized"));
  }
});
io.on("connection", (s) => {
  s.join(s.user.id);
  s.join(s.user.role);
  const timer = setTimeout(() => s.disconnect(true), 900000);
  s.on("disconnect", () => clearTimeout(timer));
});
let queue;
function configureMail(settings) {
  if (!settings.SMTP_HOST || queue) return;
  const { Queue, Worker } = require("bullmq"),
    connection = { url: E.REDIS_URL },
    smtp = require("nodemailer").createTransport({
      host: settings.SMTP_HOST,
      port: +settings.SMTP_PORT,
      secure: settings.SMTP_PORT === "465",
      auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASSWORD },
    });
  queue = new Queue("email", { connection });
  new Worker(
    "email",
    (job) => smtp.sendMail({ from: settings.MAIL_FROM, ...job.data }),
    { connection },
  ).on("failed", (_, err) => console.error("Mail delivery failed", err.code, err.responseCode));
}
configureMail(E);
function mail(to, text) {
  if (queue)
    return queue.add(
      "send",
      { to, subject: "Zaikoo", text },
      {
        attempts: 4,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: true,
      },
    );
  if (!prod && text.includes("/login?")) console.log("Local mailbox", text);
}
async function notify(id, event = "order:status_updated") {
  try {
    const o = await db.order.findUniqueOrThrow({
      where: { id },
      include: {
        restaurant: { include: { owner: true } },
        partner: true,
        payment: true,
      },
    });
    const ids = [o.userId, o.restaurant.owner.userId, o.partner?.userId].filter(
      Boolean,
    );
    io.to([...ids, A]).emit(event, { id });
    if (event === "delivery:location_updated") return;
    if (o.status === "READY_FOR_PICKUP") io.to(D).emit("notification:new");
    const text =
      o.restaurant.name + " · " + o.status + " · " + o.payment.status;
    for (const userId of ids) {
      const n = await db.notification.createMany({
        data: [{ userId, text, event: hash(id + event + userId + text) }],
        skipDuplicates: true,
      });
      if (n.count) {
        const u = await db.user.findUnique({ where: { id: userId } });
        if (u.notify) await mail(u.email, text);
      }
    }
  } catch {
    console.error("Notification failed", id);
  }
}
app.use(
  require("helmet")(),
  require("cors")({ origin, credentials: true }),
  require("cookie-parser")(),
);
app.get("/health", (_, res) => res.json({ ok: true }));
app.get("/ready", async (_, res) => {
  await redis.ping();
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});
const api = express.Router(),
  paths = {};
app.use("/api/v1", api);
api.post(
  "/payments/webhook",
  express.raw({ type: "application/json" }),
  (...args) => payments.webhook(...args),
);
const limit = (n) =>
  require("express-rate-limit").rateLimit({ limit: n, windowMs: 60000 });
api.use(express.json({ limit: "64kb" }), limit(360), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET")
    check(
      req.get("X-Tiffin") === "1" &&
        (!req.get("Origin") || req.get("Origin") === origin),
    );
  next();
});
api.use(["/auth/login", "/auth/register", "/auth/forgot-password"], limit(25));
function route(method, path, allowed, fn) {
  const url = path.replace(":id", "{id}");
  paths[url] ??= {};
  paths[url][method] = {
    summary: method + " " + path,
    description: allowed?.join(", ") || "Public",
    parameters: path.includes(":id")
      ? [{ name: "id", in: "path", required: true, schema: { type: "string" } }]
      : [],
    responses: { 200: { description: "Success" } },
  };
  api[method](path, async (req, res) => {
    const u = allowed ? await identify(req.cookies.ACCESS) : null;
    if (u) check(allowed.includes(u.role));
    if (u?.role === A && method !== "get")
      await db.auditLog.create({
        data: {
          userId: u.id,
          action: method + " " + path,
          target: req.params.id || "-",
        },
      });
    res.json(
      (await fn(u, req.body || {}, req.params.id, req, res)) ?? { ok: true },
    );
  });
}
const get = (...a) => route("get", ...a),
  post = (...a) => route("post", ...a),
  patch = (...a) => route("patch", ...a),
  del = (...a) => route("delete", ...a);
const encrypt = (p) =>
  bcrypt.hash(
    z
      .string()
      .min(10)
      .max(72)
      .refine((v) => Buffer.byteLength(v) <= 72)
      .parse(p),
    +E.BCRYPT_ROUNDS,
  );
const dummy = bcrypt.hashSync(crypto.randomUUID(), +E.BCRYPT_ROUNDS);
post("/auth/login", null, async (_, b, id, req, res) => {
  const u = await db.user.findUnique({
    where: { email: z.email().toLowerCase().parse(b.email) },
  });
  const valid = await bcrypt.compare(
    z.string().max(72).parse(b.password),
    u?.password || dummy,
  );
  check(
    valid && u?.verified && u.state === "ACTIVE",
    "Check credentials, verification and approval",
    401,
  );
  return login(db, u.id, res);
});
post("/auth/refresh", null, (_, b, id, req, res) =>
  tx(async (t) => {
    const token = req.cookies.REFRESH,
      { sub, sid } = decode(token, "REFRESH");
    check(
      (
        await t.refreshToken.deleteMany({
          where: { id: sid, hash: hash(token), user: { state: "ACTIVE" } },
        })
      ).count,
      "Session ended",
      401,
    );
    return login(t, sub, res);
  }),
);
post("/auth/logout", null, async (_, b, id, req, res) => {
  if (req.cookies.REFRESH)
    await db.refreshToken.deleteMany({
      where: { hash: hash(req.cookies.REFRESH) },
    });
  for (const k of ["ACCESS", "REFRESH"]) res.clearCookie(k, options);
});
for (const register of [true, false])
  post(
    "/auth/" + (register ? "register" : "forgot-password"),
    null,
    async (_, b) => {
      if (!queue && E.NODE_ENV === "development") {
        const file = require("node:path").join(__dirname, "../.env");
        if (require("node:fs").existsSync(file))
          configureMail(require("dotenv").parse(require("node:fs").readFileSync(file)));
      }
      const email = z.email().toLowerCase().parse(b.email);
      let u = await db.user.findUnique({ where: { email } });
      if (register) {
        const role = z.enum(roles.slice(0, 3)).parse(b.role),
          password = await encrypt(b.password);
        u = u
          ? null
          : await db.user.create({
              data: {
                name: str.parse(b.name),
                email,
                password,
                role,
                state: role === C ? "ACTIVE" : "PENDING",
                restaurantOwner: role === O ? { create: {} } : undefined,
                deliveryPartner: role === D ? { create: {} } : undefined,
              },
            });
      }
      if (u && !(b.verificationOnly === true && u.verified)) {
        const token = crypto.randomBytes(32).toString("hex");
        await db[
          u.verified ? "passwordResetToken" : "emailVerificationToken"
        ].create({
          data: {
            userId: u.id,
            expires: new Date(Date.now() + 3600000),
            hash: hash(token),
          },
        });
        await mail(
          email,
          origin + "/login?" + (u.verified ? "reset" : "verify") + "=" + token,
        );
      }
      return {
        message: queue
          ? "If your account is eligible, check your inbox and spam folder for a Zaikoo link. It expires in one hour."
          : "Email delivery is off on this local server. No email was sent. For eligible accounts, open the latest Local mailbox link in the backend terminal within one hour.",
      };
    },
  );
for (const reset of [true, false])
  post("/auth/" + (reset ? "reset-password" : "verify-email"), null, (_, b) =>
    tx(async (t) => {
      const model = t[reset ? "passwordResetToken" : "emailVerificationToken"];
      const token = await model.findFirstOrThrow({
        where: { hash: hash(str.parse(b.token)), expires: { gt: new Date() } },
      });
      await model.deleteMany({ where: { userId: token.userId } });
      await t.user.update({
        where: { id: token.userId },
        data: reset
          ? {
              password: await encrypt(b.password),
              refreshToken: { deleteMany: {} },
            }
          : { verified: true },
      });
      return { message: "Done. Sign in when approved." };
    }),
  );
get("/me", roles, (u) => u);
post("/password", roles, async (u, b) => {
  check(
    await bcrypt.compare(
      str.parse(b.current),
      (await db.user.findUnique({ where: { id: u.id } })).password,
    ),
  );
  await db.user.update({
    where: { id: u.id },
    data: {
      password: await encrypt(b.password),
      refreshToken: { deleteMany: {} },
    },
  });
});
const ctx = {
  db,
  redis,
  E,
  get,
  post,
  patch,
  del,
  roles,
  tx,
  str,
  z,
  check,
  notify,
  route,
};
require("./catalog")(ctx);
const payments = require("./payments")(ctx);
require("./orders")({ ...ctx, payments });
const spec = {
  openapi: "3.0.3",
  info: { title: "Zaikoo", version: "1.0.0" },
  servers: [{ url: "/api/v1" }],
  paths,
};
if (!prod) {
  const swagger = require("swagger-ui-express");
  app.use("/docs", swagger.serve, swagger.setup(spec));
  app.get("/openapi.json", (_, res) => res.json(spec));
}
app.use((e, req, res, next) => {
  const code =
    e instanceof z.ZodError
      ? 400
      : e.status || { P2025: 404, P2002: 409, P2034: 409 }[e.code] || 500;
  if (code >= 500) console.error("Request failed", req.route?.path, e.code);
  res
    .status(code)
    .json({
      error:
        e instanceof z.ZodError
          ? "Check " + e.issues.map((i) => i.path.join(".")).join(", ")
          : e.status && code < 500
            ? e.message
            : { 404: "Record unavailable", 409: "Conflict, refresh and retry" }[
                code
              ] || "Service unavailable",
    });
});
async function start() {
  await Promise.all([redis.connect(), db.$connect()]);
  const sub = redis.duplicate();
  await sub.connect();
  io.adapter(require("@socket.io/redis-adapter").createAdapter(redis, sub));
  server.listen(+E.PORT || 4000, E.HOST || "0.0.0.0", () =>
    console.log("API ready"),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, async () => {
      await io.close();
      await Promise.all([db.$disconnect(), redis.quit(), sub.quit()]);
      process.exit();
    });
}
if (require.main === module) start();
module.exports = { app, db, redis, spec };
