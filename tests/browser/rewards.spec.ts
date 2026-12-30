import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const own = (page: Page, items: string[]) =>
  page.route("**/rest/v1/user_items*", (route) =>
    route.fulfill({ json: items.map((item_id) => ({ item_id })) }),
  );

test("coins are spent only after a second tap, and once", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  const owned: string[] = [];
  await page.route("**/rest/v1/user_items*", (route) =>
    route.fulfill({ json: owned.map((item_id) => ({ item_id })) }),
  );
  const bought: unknown[] = [];
  await page.route("**/rest/v1/rpc/purchase_shop_item*", (route) => {
    bought.push(route.request().postDataJSON());
    owned.push("theme_neon");
    return route.fulfill({ json: null });
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page, "/season");
  const shop = page.getByRole("region", { name: "Belohnungs-Shop" });

  await shop.getByRole("button", { name: "Neon-Farbe für 300 Münzen holen" }).click();
  const ask = shop.getByRole("group", { name: "Neon-Farbe freischalten?" });
  await ask.getByRole("button", { name: "Abbrechen" }).click();
  expect(bought).toEqual([]);

  await shop.getByRole("button", { name: "Neon-Farbe für 300 Münzen holen" }).click();
  await ask.getByRole("button", { name: "300 ausgeben" }).click();
  await expect(shop.getByRole("status")).toHaveText("Neon-Farbe freigeschaltet");
  expect(bought).toEqual([{ _item_id: "theme_neon" }]);
  await expect(shop.getByRole("button", { name: "Neon-Farbe anlegen" })).toBeVisible();

  // Too dear: how far it is instead of a button that does nothing.
  await expect(shop.getByRole("progressbar", { name: "Münzen für Goldener Rahmen" })).toBeVisible();
  await expect(shop).toContainText("Noch 115 von 500");
});

test("a failed purchase says so and nothing is unlocked", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.route("**/rest/v1/rpc/purchase_shop_item*", (route) =>
    route.fulfill({ status: 400, json: { message: "Nicht genug Münzen" } }),
  );
  await open(page, "/season");
  const shop = page.getByRole("region", { name: "Belohnungs-Shop" });
  await shop.getByRole("button", { name: "Serien-Schutz für 150 Münzen holen" }).click();
  await shop.getByRole("button", { name: "150 ausgeben" }).click();
  await expect(shop.getByRole("status")).toHaveText("Nicht genug Münzen");
  await expect(shop.getByRole("button", { name: /Serien-Schutz für/ })).toBeVisible();
});

test("a ring and a colour are worn, stay after a reload and come off", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await own(page, ["frame_flame", "theme_sunset"]);
  await open(page, "/season");
  const html = page.locator("html");
  await page.getByRole("button", { name: "Flammen-Rahmen anlegen" }).click();
  await page.getByRole("button", { name: "Abendrot-Farbe anlegen" }).click();
  const mine = page.locator("[data-own-row] .person-avatar");
  await expect(mine).toHaveCSS("outline-style", "solid");
  await expect(page.locator(".standings .person-avatar").nth(1)).toHaveCSS("outline-style", "none");
  await expect(html).toHaveCSS("--primary", "#ff8a4c");

  await open(page, "/profile");
  await expect(page.locator(".alo-profile-picture")).toHaveCSS("outline-style", "solid");
  await expect(html).toHaveCSS("--primary", "#ff8a4c");

  await open(page, "/season");
  await page.getByRole("button", { name: "Flammen-Rahmen ablegen" }).click();
  await page.getByRole("button", { name: "Abendrot-Farbe ablegen" }).click();
  await expect(html).not.toHaveAttribute("data-alo-frame");
  await expect(html).not.toHaveCSS("--primary", "#ff8a4c");
});

test("a club shows who wrote what, and its tiles open across the row", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/clubs");
  const posts = page.locator(".alo-club-posts li");
  await expect(posts.nth(0)).toContainText("Dein Beitrag");
  await expect(posts.nth(1)).toContainText("Mia Sommerfeld-Rautenberg");

  const invite = page.locator("details", { has: page.getByText("Einladung", { exact: true }) });
  const closed = (await invite.boundingBox())!.width;
  await invite.locator("summary").click();
  await expect(invite).toContainText("FRUEH7");
  expect((await invite.boundingBox())!.width).toBeGreaterThan(closed * 1.8);
});

test("a post is checked before it goes out, and a deleted one can come back", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const before = tables.club_posts.length;
  await page.setViewportSize({ width: 320, height: 844 });
  await open(page, "/clubs");
  const feed = page.locator(".club-feed");
  await feed.getByRole("textbox", { name: /^Nachricht an/ }).fill("Ich bringe Tee mit");
  await page.keyboard.press("Enter");
  // Nothing is sent yet, and the next Enter is the button that sends.
  const preview = feed.getByRole("region", { name: "Beitragsvorschau" });
  await expect(preview).toContainText("Ich bringe Tee mit");
  await expect(preview.getByRole("button", { name: "Veröffentlichen" })).toBeFocused();
  expect(tables.club_posts).toHaveLength(before);
  await page.keyboard.press("Enter");
  const mine = feed.locator("li").filter({ hasText: "Ich bringe Tee mit" });
  await expect(mine).toHaveCount(1);
  expect(tables.club_posts).toHaveLength(before + 1);
  await expect(feed.getByRole("textbox", { name: /^Nachricht an/ })).toBeFocused();

  await mine.getByRole("button", { name: "Mehr zu deinem Beitrag" }).click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  await expect(mine).toHaveCount(0);
  await expect.poll(() => tables.club_posts.length).toBe(before);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(mine).toHaveCount(1);

  // Only one's own posts can be deleted.
  await feed.getByRole("button", { name: /^Mehr zum Beitrag von Jonas/ }).click();
  await expect(page.getByRole("menuitem", { name: "Text kopieren" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Löschen" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await feed.getByRole("button", { name: "Beiträge durchsuchen" }).click();
  await page.keyboard.type("bestwert");
  await expect(feed.locator("li")).toHaveCount(1);
  await feed.getByRole("button", { name: "Suche schließen" }).click();
  expect(await feed.locator("li").count()).toBeGreaterThan(1);
});
