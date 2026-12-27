const { test, expect } = require("@playwright/test");
const password = require("node:util").parseEnv(
  require("fs").readFileSync("backend/.env", "utf8"),
).DEMO_PASSWORD;
for (const [alias, url] of Object.entries({
  customer: "/",
  admin: "/admin-dashboard",
  owner: "/restaurant-dashboard",
  rider: "/delivery-dashboard",
})) {
  test(alias, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/login");
    await page
      .getByPlaceholder("Email", { exact: true })
      .fill(alias + "@tiffin.test");
    await page.getByPlaceholder("Password", { exact: true }).fill(password);
    await page.getByText("Continue", { exact: true }).click();
    await page.waitForURL("http://localhost:3000" + url);
    await page.locator("main h1, main h2").first().waitFor();
    if (alias === "customer") {
      await page.locator('main a[href^="/restaurants/"]').first().waitFor();
      await page.waitForTimeout(1600);
      await page.screenshot({ path: "docs/store.jpg", quality: 85 });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('main a[href^="/restaurants/"]').first().click();
      await page
        .getByRole("button", { name: "Add", exact: true })
        .first()
        .click();
      await page.getByText("Added to cart", { exact: true }).waitFor();
      await page.goto("/cart");
      await page.getByRole("button", { name: /Place order/ }).click();
      await page.waitForURL("**/orders");
      await page.getByText("Order placed", { exact: true }).first().waitFor();
    }
    await page.waitForTimeout(800);
    expect(errors).toEqual([]);
  });
}
