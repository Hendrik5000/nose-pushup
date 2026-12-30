import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ member: page }) => {
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
});

const top = (locator: import("@playwright/test").Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().top);

for (const width of [320, 390])
  test(`an open challenge comes first in the arena at ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/battle");
    const accept = page.getByRole("main").getByRole("button", { name: "Annehmen" });
    await expect(accept).toBeVisible();
    const search = page.getByRole("button", { name: "Gegner suchen" });
    const friend = page.getByRole("button", { name: "Jonas zum Battle einladen" });
    expect(await top(accept)).toBeLessThan(await top(search));
    expect(await top(search)).toBeLessThan(await top(friend));
    // Nothing was sent, so there is no empty box saying so.
    await expect(page.getByText(/Gesendete Einladungen/)).toHaveCount(0);

    // The code and its button share one line.
    const code = (await page.getByLabel("Beitritts-Code").boundingBox())!;
    const join = (await page.getByRole("button", { name: "Beitreten" }).boundingBox())!;
    expect(Math.abs(code.y - join.y)).toBeLessThan(4);
    expect(join.height).toBeGreaterThanOrEqual(44);

    // The invitation carries the chosen kind of battle.
    await page.getByRole("button", { name: /^60s Sprint/ }).click();
    await friend.click();
    await expect(page.getByRole("group", { name: "Battle-Einladung bestätigen" })).toContainText(
      "Jonas zum Sprint einladen?",
    );
  });

test("the season shows its ranking without a tap", async ({ member: page }) => {
  await open(page, "/season");
  const ranking = page.locator(".standings li");
  await expect(ranking.first()).toBeVisible();
  await expect(ranking.first()).toHaveAttribute("data-place", "1");
  await expect(page.locator(".standings [data-own-row]")).toHaveCount(1);
  await expect(page.getByText("Belohnungs-Shop", { exact: false })).toBeVisible();
});

test("games start with the games and one row of filters", async ({ member: page }) => {
  await open(page, "/games");
  const library = page.getByRole("heading", { name: "Alo-Spiele" });
  const hub = page.getByRole("link", { name: /GTA VI Hub/ });
  await expect(hub).toBeVisible();
  expect(await top(library)).toBeLessThan(await top(hub));

  const list = page.locator('section[aria-labelledby="alo-games-library-title"] > ul > li');
  const all = await list.count();
  const steering = page.getByLabel("Steuerung filtern");
  const choices = await steering
    .locator("option")
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(choices[0]).toBe("all");
  const counts: number[] = [];
  for (const choice of choices.slice(1)) {
    await steering.selectOption(choice);
    await expect(page.getByRole("status").filter({ hasText: /Spiele?/ })).toBeVisible();
    counts.push(await list.count());
  }
  expect(Math.min(...counts)).toBeLessThan(all);
  await steering.selectOption("all");
  await expect(list).toHaveCount(all);
});

test("a club opens with its members and posts, rarely used parts stay folded", async ({
  member: page,
}) => {
  await open(page, "/clubs");
  const part = (title: string) =>
    page.locator("details.alo-club-fold").filter({ has: page.getByText(title, { exact: true }) });
  await expect(part("Mitglieder diese Woche").locator("li").first()).toBeVisible();
  await expect(part("Mitglieder diese Woche").locator("li").first()).toHaveAttribute(
    "data-place",
    "1",
  );
  await expect(part("Beiträge").getByLabel("Nachricht")).toBeVisible();
  await expect(part("Mitgliedschaft")).not.toHaveAttribute("open");
  // What was folded by hand stays folded while the page goes on working.
  await part("Mitglieder diese Woche").locator("summary").click();
  await part("Beiträge").getByLabel("Nachricht").fill("Guten Morgen");
  await expect(part("Mitglieder diese Woche")).not.toHaveAttribute("open");
});

for (const [path, first] of [
  ["/leaderboard", "Alex"],
  ["/battle-league", "Alex"],
  ["/clubs", "Alex"],
] as const)
  test(`${path} puts the first three on a podium and cuts no name off`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await open(page, path);
    const list = page.locator(".standings > ol").first();
    const at = (place: number) => list.locator(`[data-place="${place}"]`);
    await expect(at(1)).toContainText(`${first} · Du`);
    // Read out first, second, third; seen second, first, third.
    await expect(list.locator("li").first()).toHaveAttribute("data-place", "1");
    await expect
      .poll(async () => {
        const [one, two, three] = await Promise.all(
          [1, 2, 3].map(async (place) => (await at(place).boundingBox())!),
        );
        const step = async (place: number) =>
          (await at(place).locator(".standings-number").boundingBox())!.height;
        return (
          two.x < one.x &&
          one.x < three.x &&
          (await step(1)) > (await step(2)) &&
          (await step(2)) > (await step(3))
        );
      })
      .toBe(true);
    const cut = await list
      .locator(".standings-name strong")
      .evaluateAll((names) =>
        names
          .filter((name) => name.scrollWidth > name.clientWidth + 1)
          .map((name) => name.textContent),
      );
    expect(cut).toEqual([]);
    // The numbers count up and end at the real value.
    if (path === "/battle-league") await expect(at(2)).toContainText("1.203");
    await expect(page.locator(".my-place, .alo-club-goal").first()).toBeVisible();
  });

test("the search shows itself only while somebody is looked for", async ({ member: page }) => {
  // The server is asked and does not answer yet.
  await page.route("**/_serverFn/**", (route) =>
    route.request().method() === "POST" ? undefined : route.fallback(),
  );
  await open(page, "/battle");
  await expect(page.locator(".battle-radar")).toHaveCount(0);
  await page.getByRole("button", { name: "Gegner suchen" }).click();
  await expect(page.getByText("Gegner wird gesucht …")).toBeVisible();
  await expect(page.locator(".battle-search small")).toHaveText(/^[1-9]\d* s$/);
  await page.getByRole("button", { name: "Suche abbrechen" }).click();
  await expect(page.locator(".battle-radar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Gegner suchen" })).toBeVisible();
});

test("a level battle is a draw in the arena and in the league", async ({ member: page }) => {
  await open(page, "/battle");
  await expect(page.locator(".battle-history li").filter({ hasText: "33 : 33" })).toContainText(
    "Unentschieden",
  );
  await open(page, "/battle-league");
  await page.getByText("Letzte 5 Kämpfe").click();
  await expect(page.locator('.battle-marks [data-result="draw"]')).toHaveCount(1);
  await expect(page.locator('.battle-marks [data-result="lost"]')).toHaveCount(2);
});

test("the podium is built up, and stands at once with less motion", async ({ member: page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await open(page, "/leaderboard");
    const first = page.locator('.standings [data-place="1"]');
    await expect(first).toBeVisible();
    const names = await first
      .locator(".standings-number")
      .evaluate((step) => getComputedStyle(step).animationName);
    expect(names).toBe(reducedMotion === "reduce" ? "none" : "standings-step");
  }
});

test("unknown ranking values do not become podium places or distances", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  for (const profile of tables.public_profiles) {
    profile.xp = null;
    profile.battle_rating = null;
  }
  for (const path of ["/leaderboard", "/battle-league"]) {
    await open(page, path);
    const list = page.locator(".standings > ol").first();
    await expect(list.locator("li").first()).toBeVisible();
    await expect(list).not.toHaveAttribute("data-podium", "true");
    await expect(list.locator("[data-place]")).toHaveCount(0);
    await expect(list.locator(".standings-number").first()).toHaveText("–");
    await expect(page.locator(".my-place")).toHaveCount(0);
  }
});

test("a club post disappears only after its exact deletion is confirmed and undo restores it", async ({
  member: page,
}) => {
  let wrong = true;
  const deleted: string[] = [];
  await page.route("**/rest/v1/club_posts?*", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    const url = new URL(route.request().url());
    deleted.push(url.searchParams.get("id") ?? "");
    expect(url.searchParams.get("club_id")).toMatch(/^eq\./);
    expect(url.searchParams.get("user_id")).toBe("eq.00000000-0000-4000-8000-000000000001");
    if (wrong) return route.fulfill({ json: [{ id: "another-post" }] });
    return route.fallback();
  });
  await open(page, "/clubs");
  const own = page.getByText("Wer ist morgen um sechs am Elbstrand dabei?", { exact: true });
  const remove = async () => {
    await page.getByRole("button", { name: "Mehr zu deinem Beitrag" }).click();
    await page.getByRole("menuitem", { name: "Löschen" }).click();
  };
  await expect(own).toBeVisible();
  await remove();
  await expect(page.getByText("Der Beitrag konnte nicht gelöscht werden.")).toBeVisible();
  await expect(own).toBeVisible();
  await expect(page.getByRole("button", { name: "Rückgängig" })).toHaveCount(0);
  wrong = false;
  await remove();
  await expect(own).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(own).toBeVisible();
  expect(deleted).toHaveLength(2);
  expect(deleted[0]).toBe(deleted[1]);
});
