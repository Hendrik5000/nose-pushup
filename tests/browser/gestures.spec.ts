import type { Locator, Page, Request } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;

/** One finger along the given steps, as Chromium sees a real one. */
async function finger(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  const session = await page.context().newCDPSession(page);
  const touch = (type: string, points: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: points });
  await touch("touchStart", [from]);
  for (let step = 1; step <= 10; step++)
    await touch("touchMove", [{ x: from.x + (dx * step) / 10, y: from.y + (dy * step) / 10 }]);
  return () => touch("touchEnd", []);
}
async function swipe(row: Locator, dx: number, picture?: string) {
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  const lift = await finger(
    row.page(),
    { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 24) },
    dx,
    2,
  );
  if (picture) await row.page().screenshot({ path: picture });
  await lift();
}

test.use({ hasTouch: true });

test("a finger ticks a row off, removes it and gets it back", async ({ member: page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/tools?tool=shopping");
  const list = page.getByRole("dialog", { name: "Einkaufsliste" });
  const field = list.getByRole("textbox", { name: "Was fehlt?" });
  await field.fill("Milch, Brot");
  await field.press("Enter");
  const row = (name: string) => list.locator(".swipe-row", { hasText: name });

  await swipe(row("Milch"), 40);
  await expect(list.getByRole("checkbox", { name: "Milch" })).not.toBeChecked();
  await swipe(row("Milch"), 130, shots && `${shots}swipe-right.png`);
  await expect(list.getByRole("checkbox", { name: "Milch" })).toBeChecked();
  await swipe(row("Brot"), -130, shots && `${shots}swipe-left.png`);
  await expect(list.getByRole("checkbox", { name: "Brot" })).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(list.getByRole("checkbox", { name: "Brot" })).toBeVisible();
});

test("pulling a page down reads it again", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page, "/season", async () => {
    let reads = 0;
    // The global account sync can read its own tables independently of this gesture.
    // Count the season page's actual loader, not unrelated background requests.
    const observeSeason = (request: Request) => {
      if (new URL(request.url()).pathname === "/rest/v1/seasons") reads++;
    };
    page.on("request", observeSeason);
    try {
      const title = page.getByRole("heading", { level: 1 }).first();
      const box = (await title.boundingBox())!;
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await (
        await finger(page, start, 0, 60)
      )();
      await page.waitForTimeout(400);
      expect(reads).toBe(0);
      const lift = await finger(page, start, 0, 260);
      await expect(page.locator(".pull-refresh")).toHaveAttribute("data-armed", "");
      if (shots) await page.screenshot({ path: `${shots}pull.png` });
      await lift();
      await expect.poll(() => reads).toBeGreaterThan(0);
      await expect(page.locator(".pull-refresh")).not.toHaveAttribute("data-busy", "true");
    } finally {
      page.off("request", observeSeason);
    }
  });
});

test("the dashboard tells the day from morning to evening", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  const now = new Date();
  now.setHours(10, 10, 0, 0);
  await page.clock.setFixedTime(now);
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/dashboard");
  const day = page.getByRole("region", { name: "Heute", exact: true });
  await expect(day.getByText("Heute steht nichts an.")).toBeVisible();

  await day.getByRole("button", { name: "Termin eintragen" }).click();
  for (const [title, time] of [
    ["Frühstück", "08:00"],
    ["Mathe-Nachhilfe", "10:00"],
    ["Zahnarzt", "15:30"],
  ]) {
    await page.getByRole("button", { name: "Neuer Termin" }).click();
    await page.getByRole("textbox", { name: "Neuer Termin" }).fill(title);
    await page.getByLabel("Uhrzeit").fill(time);
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
  }
  await page.keyboard.press("Escape");
  await expect(day.getByRole("listitem")).toHaveCount(2);
  await expect(day.getByRole("listitem").first()).toContainText("Mathe-Nachhilfe");
  await expect(day.getByRole("listitem").first()).toContainText("Jetzt");
  await day.getByRole("button", { name: "1 schon vorbei" }).click();
  await expect(day.getByRole("listitem").first()).toContainText("Frühstück");
  await day.scrollIntoViewIfNeeded();
  if (shots) await page.screenshot({ path: `${shots}day.png` });
  expect(await problems(page)).toEqual([]);
});

test("a tap before the calendar is loaded still opens it", async ({ member: page }) => {
  let deliver = () => {};
  const tapped = new Promise<void>((done) => (deliver = done));
  await page.route(/\/alo\/AloWorkspace\.tsx/, async (route) => {
    await tapped;
    await route.fallback();
  });
  await open(page, "/dashboard");
  const day = page.getByRole("region", { name: "Heute", exact: true });
  await day.getByRole("button", { name: "Termin eintragen" }).click();
  await expect(page.getByRole("button", { name: "Neuer Termin" })).toHaveCount(0);
  deliver();
  await expect(page.getByRole("button", { name: "Neuer Termin" })).toBeVisible();
});

test("the search does things right away", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page, "/training");
  await page.keyboard.press("Control+k");
  const field = page.getByRole("searchbox").first();
  await field.fill("500 ml Wasser");
  const row = page.locator(".search-commands button").first();
  await expect(row).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}search.png` });
  await row.click();
  await expect(page.getByRole("button", { name: "Rückgängig" })).toBeVisible();
});
