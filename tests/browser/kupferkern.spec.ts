import { readFileSync } from "node:fs";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("Kupferkern keeps its stars and goes on with the next puzzle", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 320, height: 700 });
  const document = readFileSync("private-game-preview/kupferkern.html", "utf8");
  await page.route("**/_serverFn/**", (route) =>
    (route.request().postData() ?? "").includes("kupferkern")
      ? route.fulfill({ json: { result: document, context: {} } })
      : route.fallback(),
  );
  await page.goto("/games?game=kupferkern");
  const game = page.frameLocator("iframe[title='Kupferkern']");
  await expect(game.getByRole("button", { name: "Rätsel 1 / 60" })).toBeVisible();
  const next = game.getByRole("button", { name: "Weiter", exact: true });
  for (let hints = 0; hints < 10 && !(await next.isVisible()); hints++)
    await game.getByRole("button", { name: /^Tipp/ }).click();
  await expect(next).toBeVisible();
  await expect(game.getByRole("img", { name: /von 3 Sternen/ })).toBeVisible();

  await page.reload();
  await game.getByRole("button", { name: "Rätsel 2 / 60" }).click();
  const levels = game.getByRole("dialog", { name: "Alle Rätsel" });
  await expect(levels.getByRole("button", { name: /^Rätsel 1, \d von 3 Sternen/ })).toBeVisible();
  await expect(levels.getByRole("button", { name: "Rätsel 5, noch gesperrt" })).toBeDisabled();
  await levels.getByRole("button", { name: "Rätsel 4", exact: true }).click();
  await expect(game.getByRole("button", { name: "Rätsel 4 / 60" })).toBeVisible();
  // Every field stays large enough for a finger, and nothing runs out at the side.
  const sizes = await game.locator("body").evaluate((body) => ({
    field: body.querySelector(".piece")!.getBoundingClientRect().width,
    over: document.documentElement.scrollWidth - innerWidth,
  }));
  expect(sizes.field).toBeGreaterThanOrEqual(44);
  expect(sizes.over).toBeLessThanOrEqual(0);
});
