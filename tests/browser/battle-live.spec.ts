import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const soon = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

/** The newest battle of the filled account, brought into another state. */
async function battle(page: Page, change: Record<string, unknown>) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const row = Object.assign(tables.battles[0], change);
  return { tables, row, path: `/battle/${row.id}`, me: row.host_id };
}
const running = () => ({ status: "active", started_at: soon(-10), ends_at: soon(50) });

/** Counts like the server: every tap is one more, and only the server knows the number. */
async function counting(page: Page, from = 0) {
  const seen = { taps: 0 };
  await page.route("**/rest/v1/rpc/battle_action", (route) => {
    seen.taps++;
    return route.fulfill({
      json: { host_count: from + seen.taps, guest_count: 2 },
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  return seen;
}
const ring = (page: Page) => page.getByRole("button", { name: /^Wiederholung zählen/ });

test("the waiting room shows the code and hands it on", async ({ member: page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void (document.title = text) },
    });
  });
  const { path } = await battle(page, { status: "waiting", guest_id: null, code: "K7PXQ2" });
  await open(page, path);
  await expect(page.getByText("K7PXQ2", { exact: true })).toBeVisible();
  await expect(page.getByText("Noch niemand")).toBeVisible();
  await expect(page.getByRole("button", { name: "Battle starten" })).toHaveCount(0);
  await page.getByRole("button", { name: "Code kopieren" }).click();
  await expect(page.getByText("Code kopiert.")).toBeVisible();
  await expect(page).toHaveTitle("K7PXQ2");
  await page.getByRole("button", { name: "Code teilen" }).click();
  await expect(page.getByText("Link kopiert.")).toBeVisible();
  await expect(page).toHaveTitle(new URL("/battle?code=K7PXQ2", page.url()).href);
  expect(await problems(page)).toEqual([]);
});

test("the opponent has a name, and only the host starts", async ({ member: page }) => {
  const { path, row, tables } = await battle(page, { status: "waiting" });
  await open(page, path);
  await expect(page.getByText("Mia Sommerfeld-Rautenberg ist bereit.")).toBeVisible();
  // The backend of these tests refuses it. That has to be said, not swallowed.
  await page.getByRole("button", { name: "Battle starten" }).click();
  await expect(page.getByRole("alert")).toContainText("konnte nicht gestartet werden");

  Object.assign(tables.battles[0], { host_id: row.guest_id, guest_id: row.host_id });
  await open(page, path);
  await expect(page.getByText("Dein Gegner gibt den Startschuss.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Battle starten" })).toHaveCount(0);
});

test("a tap anywhere on the field counts once, and so does a key", async ({ member: page }) => {
  const { path } = await battle(page, running());
  const seen = await counting(page);
  await open(page, path);
  await ring(page).click();
  await expect(ring(page)).toContainText("1");
  expect(seen.taps).toBe(1);

  const field = page.getByRole("region", { name: "Live-Stand" });
  await field.click({ position: { x: 20, y: 200 } });
  await expect(ring(page)).toContainText("2");
  await ring(page).press("Space");
  await ring(page).press("Enter");
  await expect(ring(page)).toContainText("4");
  expect(seen.taps).toBe(4);
  await expect(page.getByText("Du führst mit 4")).toBeVisible();
  expect(await problems(page)).toEqual([]);

  // Leaving is not a repetition.
  await page.getByRole("link", { name: "Zur Alo-Startseite" }).click();
  await expect(page).not.toHaveURL(/\/battle/);
  expect(seen.taps).toBe(4);
});

test("a page that was closed goes on from what both have done", async ({ member: page }) => {
  const { path, row, tables, me } = await battle(page, running());
  tables.battle_reps = [...Array(14)].map((_, index) => ({
    id: `rep-${index}`,
    battle_id: row.id,
    user_id: index < 9 ? me : row.guest_id,
    count: 1,
  }));
  await open(page, path);
  await expect(ring(page)).toContainText("9");
  await expect(page.getByText("Du führst mit 4")).toBeVisible();
});

test("a lost connection is said, not hidden", async ({ member: page }) => {
  const { path } = await battle(page, running());
  await page.route("**/rest/v1/rpc/battle_action", (route) => route.abort());
  await open(page, path);
  await ring(page).click();
  await expect(page.getByRole("alert")).toContainText("Gerade wird nicht gezählt.");
  await expect(ring(page)).toContainText("0");
});

test("a battle that is gone leads on instead of loading forever", async ({ member: page }) => {
  const { path, row } = await battle(page, { status: "cancelled" });
  await open(page, path);
  await expect(page.getByText("Dieses Battle wurde abgebrochen.")).toBeVisible();
  row.id = "elsewhere";
  await open(page, path);
  await expect(page.getByText("Dieses Battle gibt es nicht")).toBeVisible();
  await page.getByRole("link", { name: "Neues Battle" }).click();
  await expect(page).toHaveURL(/\/battle$/);
});

test("a battle that cannot be read offers another try", async ({ member: page }) => {
  const { path } = await battle(page, {});
  let broken = true;
  await page.route("**/rest/v1/battles?*", (route) =>
    broken ? route.fulfill({ status: 400, json: { code: "XX000" } }) : route.fallback(),
  );
  await open(page, path);
  await expect(page.getByRole("alert")).toContainText("konnte nicht geladen werden");
  broken = false;
  await page.getByRole("button", { name: "Erneut versuchen" }).click();
  await expect(page.getByRole("heading", { name: "Sieg" })).toBeVisible();
});

test("a shared link brings the code along and nobody joins by accident", async ({
  member: page,
}) => {
  await battle(page, {});
  await open(page, "/battle?code=k7pxq2");
  await expect(
    page.getByRole("heading", { name: "Du wurdest zum Battle eingeladen" }),
  ).toBeVisible();
  await expect(page.getByLabel("Beitritts-Code")).toHaveValue("K7PXQ2");
  await expect(page.getByRole("button", { name: "Beitreten" })).toBeEnabled();
  await expect(page).toHaveURL(/\/battle\?code=/);
  expect(await problems(page)).toEqual([]);

  await open(page, "/battle?code=%3Cb%3E");
  await expect(page.getByRole("heading", { name: "Battle beitreten" })).toBeVisible();
  await expect(page.getByLabel("Beitritts-Code")).toHaveValue("");

  const malformed = encodeURIComponent(JSON.stringify({ toString: null, valueOf: null }));
  await open(page, `/battle?code=${malformed}`);
  await expect(page.getByRole("heading", { name: "Battle beitreten" })).toBeVisible();
  await expect(page.getByLabel("Beitritts-Code")).toHaveValue("");
  await open(page, "/battle?code=123456");
  await expect(page.getByLabel("Beitritts-Code")).toHaveValue("123456");
});

test("a past battle names the opponent and opens its result", async ({ member: page }) => {
  await battle(page, {});
  await open(page, "/battle");
  await page.getByRole("link", { name: /^Sieg gegen Mia Sommerfeld-Rautenberg/ }).click();
  await expect(page.getByText("Du hast 2 Wiederholungen mehr geschafft.")).toBeVisible();
});

test("a past battle keeps its score in the card with wide letters", async ({ member: page }) => {
  await battle(page, {});
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page, "/battle");
  const draw = page.getByRole("link", { name: /^Unentschieden gegen/ });
  await expect(draw).toBeVisible();
  // As wide as with the phone's own font, before the one of Alo has arrived.
  await page.evaluate(() => (document.documentElement.style.fontSize = "19px"));
  const over = await draw.evaluate(
    (row) =>
      row.lastElementChild!.getBoundingClientRect().right - row.getBoundingClientRect().right,
  );
  expect(over).toBeLessThanOrEqual(1);
});
