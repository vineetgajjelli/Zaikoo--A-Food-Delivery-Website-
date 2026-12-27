const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline/promises");
const { Writable } = require("node:stream");
const { createRequire } = require("node:module");
const backend = createRequire(path.resolve(__dirname, "../backend/package.json"));
const file = path.resolve(__dirname, "../backend/.env");

async function setup() {
  if (!process.stdin.isTTY) throw new Error("Interactive terminal required");
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const input = readline.createInterface({ input: process.stdin, output, terminal: true });
  let user, pass;
  try {
    user = (await input.question("Gmail sender address: ")).trim();
    if (!backend("zod").z.email().safeParse(user).success || /[#'"]/.test(user))
      return console.error("Invalid sender address."), process.exitCode = 1;
    process.stdout.write("Google app password (hidden): ");
    hidden = true;
    pass = (await input.question("")).replace(/\s/g, "");
  } finally {
    input.close();
    console.log();
  }
  if (!/^[a-zA-Z0-9]{16}$/.test(pass)) {
    console.error("Enter a 16-character Google app password.");
    process.exitCode = 1;
    return;
  }
  const host = "smtp.gmail.com";
  await backend("nodemailer").createTransport({
    host, port: 465, secure: true, auth: { user, pass }, connectionTimeout: 15000,
  }).verify();
  let content = fs.readFileSync(file, "utf8");
  const settings = { SMTP_HOST: host, SMTP_PORT: "465", SMTP_USER: user,
    SMTP_PASSWORD: pass, MAIL_FROM: user };
  for (const [key, value] of Object.entries(settings)) {
    const line = new RegExp("^" + key + "=[^\\r\\n]*", "gm");
    content = line.test(content)
      ? content.replace(line, () => key + "=" + value)
      : content.trimEnd() + "\n" + key + "=" + value + "\n";
  }
  fs.writeFileSync(file, content);
  console.log("Gmail authentication succeeded. Select Resend verification link on the login page.");
}

setup().catch((error) => {
  console.error("Gmail setup failed.", error.code || "Check the sender and app password.");
  process.exitCode = 1;
});
