import fs from "node:fs";
import { randomBytes } from "node:crypto";
const key = () => randomBytes(32).toString("hex");
function setup(file, values = {}) {
  if (fs.existsSync(file)) return;
  let data = fs.readFileSync(file.replace(/\.local$/, "") + ".example", "utf8");
  for (const [k, v] of Object.entries(values))
    data = data.replace(k + "=\n", k + "=" + v + "\n");
  fs.writeFileSync(file, data, { mode: 0o600 });
}
setup(".env", { POSTGRES_PASSWORD: key() });
const pwd = fs.readFileSync(".env", "utf8").match(/POSTGRES_PASSWORD=(\w+)/)[1];
if (!fs.existsSync("backend/.env")) {
  setup("backend/.env", {
    JWT_ACCESS_SECRET: key(),
    JWT_REFRESH_SECRET: key(),
    DEMO_PASSWORD: key().slice(0, 16),
  });
  fs.writeFileSync(
    "backend/.env",
    fs
      .readFileSync("backend/.env", "utf8")
      .replace(":PASSWORD@", ":" + pwd + "@"),
  );
}
setup("frontend/.env.local");
console.log("Configuration ready. See DEMO_PASSWORD in backend/.env");
