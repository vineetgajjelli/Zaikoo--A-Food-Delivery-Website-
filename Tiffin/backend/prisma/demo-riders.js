const riders = [
  ["rider3@tiffin.test", "Aarav"],
  ["rider4@tiffin.test", "Meera"],
  ["rider5@tiffin.test", "Kabir"],
];

async function addRiders(db, password) {
  for (const [email, name] of riders) {
    await db.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name,
        password,
        verified: true,
        notify: false,
        role: "DELIVERY_PARTNER",
        deliveryPartner: { create: {} },
      },
    });
  }
}
module.exports = { riders, addRiders };

if (require.main === module) {
  require("dotenv").config();
  const env = process.env;
  if (
    env.NODE_ENV !== "development" ||
    !env.DEMO_PASSWORD ||
    !["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname)
  )
    throw Error("Local development only");
  const db = new (require("@prisma/client").PrismaClient)();
  require("bcrypt")
    .hash(env.DEMO_PASSWORD, 12)
    .then((password) => db.$transaction((t) => addRiders(t, password)))
    .finally(() => db.$disconnect());
}
