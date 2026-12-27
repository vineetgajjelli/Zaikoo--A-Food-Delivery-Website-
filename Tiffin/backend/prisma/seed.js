require("dotenv").config();
const db = new (require("@prisma/client").PrismaClient)(),
  { categories, shops } = require("./data");
async function seed() {
  if (process.env.NODE_ENV === "production" || !process.env.DEMO_PASSWORD)
    throw Error("Development only");
  if (await db.user.count()) return;
  const password = await require("bcrypt").hash(process.env.DEMO_PASSWORD, 12);
  await db.$transaction(
    async (t) => {
      const person = (alias, role, extra = {}) =>
        t.user.create({
          data: {
            name: alias,
            email: alias + "@tiffin.test",
            role,
            password,
            verified: true,
            ...extra,
          },
          include: { restaurantOwner: true },
        });
      const customer = await person("customer", "CUSTOMER", {
        address: {
          create: {
            label: "Home",
            line: "Road 12, Banjara Hills, Hyderabad",
            lat: 17.4126,
            lng: 78.4347,
            phone: "9000000000",
          },
        },
      });
      await person("admin", "ADMIN");
      for (const a of ["rider", "rider2"])
        await person(a, "DELIVERY_PARTNER", {
          deliveryPartner: { create: {} },
        });
      await require("./demo-riders").addRiders(t, password);
      const owners = await Promise.all(
        ["owner", "owner2"].map((a) =>
          person(a, "RESTAURANT_OWNER", { restaurantOwner: { create: {} } }),
        ),
      );
      await t.settings.create({
        data: {
          id: "main",
          fee: 2500,
          commission: 12,
          banner: "40% off your order",
        },
      });
      for (const [code, percent, cap] of [
        ["FEAST40", 40, 12000],
        ["ZAIKOO20", 20, 8000],
      ])
        await t.coupon.create({
          data: { code, percent, cap, minimum: 15000, limit: 1000 },
        });
      const ids = [];
      for (const data of categories)
        ids.push((await t.foodCategory.create({ data })).id);
      for (const [i, { menu, c, ...r }] of shops.entries()) {
        const { id: restaurantId } = await t.restaurant.create({
          data: {
            ...r,
            ownerId: owners[i % 2].restaurantOwner.id,
            hours: { create: { start: 0, end: 1440 } },
          },
        });
        for (const [j, d] of menu.entries()) {
          const { price, name } = d,
            total = price + Math.round(price / 20) + 3000;
          const item = await t.menuItem.create({
            data: {
              ...d,
              categoryId: ids[c],
              restaurantId,
              option: { create: { name: "Large", price: 4000 } },
            },
          });
          if (!j)
            await t.order.create({
              data: {
                restaurantId,
                userId: customer.id,
                key: "seed" + i,
                status: "DELIVERED",
                subtotal: price,
                discount: 0,
                tax: Math.round(price / 20),
                fee: 3000,
                total,
                commission: Math.round(price * 0.12),
                method: "COD",
                address: "Banjara Hills",
                lat: 17.4126,
                lng: 78.4347,
                phone: "9000000000",
                distance: 2,
                eta: 30,
                note: "",
                createdAt: new Date(Date.now() - (i + 1) * 86400000),
                orderItem: {
                  create: { itemId: item.id, name, price, qty: 1, note: "" },
                },
                history: { create: { status: "DELIVERED" } },
                payment: { create: { amount: total, status: "PAID" } },
                review: {
                  create: {
                    restaurantId,
                    userId: customer.id,
                    stars: 5,
                    text: "Arrived warm and beautifully packed.",
                  },
                },
              },
            });
        }
      }
    },
    { timeout: 30000 },
  );
}
seed().finally(() => db.$disconnect());
