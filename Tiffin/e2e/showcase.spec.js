const { test, expect } = require("@playwright/test");
test("promotions link to matching searches with or without WebGL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : original.call(this, type, ...args);
    };
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  for (const cat of ["Biryani", "Desserts", "Pizza"]) {
    await page.getByRole("button", { name: "Show " + cat }).click();
    await expect(page.locator(".hero a")).toHaveAttribute(
      "href",
      "/restaurants?q=" + cat,
    );
    await expect(page.locator(".plate img")).toBeVisible();
  }
  await expect(page.locator(".drag")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.locator(".hero a").click();
  await expect(page.locator("#listing h2")).toContainText("Pizza");
});
test("3D dish can rotate with keyboard input in reduced motion mode", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  test.skip(
    !(await page.evaluate(
      () => !!document.createElement("canvas").getContext("webgl2"),
    )),
    "WebGL2 unavailable",
  );
  const dish = page.locator(".showcase");
  await expect(dish).toHaveAttribute("tabindex", "0", { timeout: 15000 });
  await dish.focus();
  await page.waitForTimeout(800);
  const first = await dish.screenshot();
  await dish.press("ArrowRight");
  await page.waitForTimeout(700);
  expect((await dish.screenshot()).equals(first)).toBe(false);
  await page.getByLabel("Show Desserts").click();
  await expect(dish).toHaveAttribute("aria-label", /^Desserts\./);
});
