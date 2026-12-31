import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

for (const scheme of ["light", "dark"] as const) {
  test(`the dashboard has its own version for each part of the day, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/dashboard");
    const spaces = page.getByRole("group", { name: "Space auswählen" });
    await expect(spaces.getByRole("button", { name: "Alltag" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await spaces.getByRole("button", { name: "Schule" }).click();
    await expect(page.getByText("Stundenplan und Aufgaben zuerst")).toBeVisible();
    await expect(page.getByRole("link", { name: "Mira fragen" })).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `space-school-${scheme}`);
    await page.reload();
    await expect(page.getByText("Stundenplan und Aufgaben zuerst")).toBeVisible();

    await spaces.getByRole("button", { name: "Zeiten" }).click();
    const tool = page.getByRole("dialog", { name: "Spaces" });
    await tool.getByRole("switch", { name: /Nach Uhrzeit/ }).click();
    await tool.getByText("Gaming", { exact: true }).last().click();
    const hour = tool.getByRole("spinbutton", { name: "Gaming, Stunde" });
    await hour.focus();
    await page.keyboard.press("ArrowUp");
    await expect(tool.getByText("19:00")).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `space-times-${scheme}`);
    await tool.getByRole("button", { name: "Alltag" }).click();
    await expect(tool.getByRole("switch", { name: /Nach Uhrzeit/ })).not.toBeChecked();
  });

  test(`the island shows what goes on and opens the control centre, ${scheme}`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/tools?tool=race");
    await expect(page.locator(".alo-island")).toHaveCount(0);
    const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
    await race.getByRole("button", { name: /Start/ }).click();
    await race.getByRole("button", { name: "Schließen" }).click();
    const island = page.locator(".alo-island button");
    await expect(island).toContainText("Lauf und Kraft");
    await expect(island.locator("time")).toHaveText(/0:\d\d/);
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-tools-${scheme}`);
    await island.click();
    await expect(race).toBeVisible();
    await race.getByRole("button", { name: "Schließen" }).click();

    const box = (await island.boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + 15);
    await page.mouse.down();
    const centre = page.getByRole("dialog", { name: "Kontrollzentrum" });
    await expect(centre).toBeVisible();
    await page.mouse.up();
    await expect(centre).toContainText("Teil 1 von 16");
    expect(await problems(page)).toEqual([]);
    await shot(page, `control-${scheme}`);
    await centre.getByRole("button", { name: "Hell", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "light");
    await page.keyboard.press("Escape");
    await expect(centre).toHaveCount(0);
    await island.press("Shift+F10");
    await expect(centre).toBeVisible();
  });

  test(`the universe leads to apps and friends, ${scheme}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/tools?tool=universe");
    const tool = page.getByRole("dialog", { name: "Alo Universum" });
    const planets = tool.getByRole("group", { name: "Planeten" });
    await expect(planets.locator("[data-friend]").first()).toBeAttached();
    await shot(page, `universe-${scheme}`);
    await planets.getByRole("button", { name: "Health" }).focus();
    await page.keyboard.press("Enter");
    await expect(tool.getByRole("heading", { name: "Health" })).toBeVisible();
    await page.waitForTimeout(700);
    expect(await problems(page)).toEqual([]);
    await shot(page, `universe-health-${scheme}`);
    await tool.getByRole("button", { name: "Health öffnen" }).click();
    await expect(page).toHaveURL(/\/health/);
  });
}

test("a friend's planet leads straight to the chat with this person", async ({ member: page }) => {
  const dm = "10000000-0000-4000-8000-000000000001";
  (await fillAccount(page)).postfach_items = [];
  const asked: unknown[] = [];
  await page.route("**/rest/v1/rpc/get_or_create_dm", (route) => {
    if (route.request().method() !== "OPTIONS") asked.push(route.request().postDataJSON());
    return route.fulfill({
      json: dm,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  await open(page, "/tools?tool=universe");
  const tool = page.getByRole("dialog", { name: "Alo Universum" });
  await tool.locator("[data-friend]").first().focus();
  await page.keyboard.press("Enter");
  expect(asked).toEqual([]);
  await tool.getByRole("button", { name: /schreiben$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/chat\\?dm=${dm}`));
  expect(asked).toHaveLength(1);
});

// Pages that fill the height on their own keep their lower edge above the dock.
for (const path of ["/ai", "/chat", "/areas", "/training", "/profile", "/dashboard"])
  test(`the island takes its own row on ${path}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, "/tools?tool=race");
    const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
    await race.getByRole("button", { name: /Start/ }).click();
    await open(page, path);
    const island = page.locator(".alo-island button");
    await expect(island).toBeVisible();
    const low = (await island.boundingBox())!;
    const title = await page.locator("h1:visible").first().boundingBox();
    if (title && title.width > 2) expect(title.y).toBeGreaterThanOrEqual(low.y + low.height - 1);
    const dock = (await page.locator(".alo-shell-dock").boundingBox())!;
    expect(dock.y + dock.height).toBeLessThanOrEqual(781);
    const field = page.locator("main textarea:visible").first();
    if (["/ai", "/chat"].includes(path) && (await field.count())) {
      const box = (await field.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(dock.y + 1);
    }
    expect(await problems(page)).toEqual([]);
    await shot(page, `island-${path.slice(1)}`);
  });

test("the island and the spaces fit a computer", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, "/tools?tool=race");
  const race = page.getByRole("dialog", { name: "Lauf und Kraft" });
  await race.getByRole("button", { name: /Start/ }).click();
  await open(page, "/dashboard");
  await page
    .getByRole("group", { name: "Space auswählen" })
    .getByRole("button", { name: "Gym" })
    .click();
  await expect(page.locator(".alo-island button")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await shot(page, "space-wide");
});

test("the universe uses the width of a computer", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, "/tools?tool=universe");
  const universe = page.locator(".universe");
  await expect(universe.locator("[data-friend]").first()).toBeAttached();
  expect((await universe.boundingBox())!.width).toBeGreaterThan(600);
  await shot(page, "universe-wide");
});
