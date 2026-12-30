import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  return tables;
}

/** A position every second, each about ten metres further north. It goes on after a reload. */
const walk = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition: (onFix: (position: unknown) => void) =>
          window.setInterval(() => {
            const step = Number(sessionStorage.getItem("steps") ?? 0) + 1;
            sessionStorage.setItem("steps", String(step));
            const coords = { latitude: 53.5 + step * 0.00008, longitude: 10, accuracy: 5 };
            onFix({ coords: { ...coords, speed: null }, timestamp: Date.now() });
          }, 1_000),
        clearWatch: (id: number) => window.clearInterval(id),
      },
    });
  });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).filter({ visible: true });
const distance = async (page: Page) =>
  Number(
    (await page.locator(".alo-run-distance-number").innerText())
      .match(/\d+,\d+/)![0]
      .replace(",", "."),
  );

test("a run survives a reload, and the break does not count", async ({ member: page }) => {
  const tables = await fill(page);
  await walk(page);
  await open(page, "/run", () => expect(button(page, "Lauf starten")).toBeVisible());
  const before = tables.runs.length;
  await button(page, "Lauf starten").click();
  await expect(async () => expect(await distance(page)).toBeGreaterThan(0.04)).toPass();
  const reached = await distance(page);

  await page.reload();
  await expect(page.getByText(/^Dein Lauf ist pausiert/)).toBeVisible();
  const kept = await distance(page);
  expect(kept).toBeGreaterThanOrEqual(reached);
  // Paused means paused: neither the clock nor the distance goes on.
  await page.waitForTimeout(2_500);
  expect(await distance(page)).toBe(kept);

  await button(page, "Fortsetzen").click();
  await expect(async () => expect(await distance(page)).toBeGreaterThan(kept + 0.02)).toPass();
  await button(page, "Beenden").click();
  await expect(page.getByText("Lauf gespeichert.")).toBeVisible();
  expect(tables.runs).toHaveLength(before + 1);
  const saved = tables.runs[before] as {
    distance_m: number;
    path: { d: number; e: number; s?: 1 }[];
  };
  expect(saved.path.at(-1)!.d).toBe(saved.distance_m);
  expect(saved.path.filter((point) => point.s)).toHaveLength(1);

  // Nothing is left over for the next visit.
  await button(page, "Fertig").click();
  await page.reload();
  await expect(button(page, "Lauf starten")).toBeVisible();
});

test("a finished run that cannot be saved waits on the device", async ({ member: page }) => {
  const tables = await fill(page);
  await walk(page);
  let refuse = true;
  await page.route("**/rest/v1/runs*", (route) =>
    refuse && route.request().method() === "POST"
      ? route.fulfill({
          status: 400,
          json: { message: "no" },
          headers: { "access-control-allow-origin": "*" },
        })
      : route.fallback(),
  );
  await open(page, "/run", () => expect(button(page, "Lauf starten")).toBeVisible());
  const before = tables.runs.length;
  await button(page, "Lauf starten").click();
  await expect(async () => expect(await distance(page)).toBeGreaterThan(0.02)).toPass();
  await button(page, "Beenden").click();
  const waiting = page.getByText(/ist noch nicht gespeichert\./);
  await expect(waiting).toBeVisible();

  await page.reload();
  await expect(waiting).toBeVisible();
  // A new run would push it out, so there is none before this one is settled.
  await expect(button(page, "Lauf starten")).toHaveCount(0);
  refuse = false;
  await button(page, "Erneut versuchen").first().click();
  await expect(page.getByText("Lauf gespeichert.")).toBeVisible();
  expect(tables.runs).toHaveLength(before + 1);
});

test("a goal says how long it takes at one's own pace", async ({ member: page }) => {
  await fill(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page, "/run", () => expect(button(page, "Lauf starten")).toBeVisible());
  const goals = page.getByRole("group", { name: "Distanzziel" }).filter({ visible: true });
  const tops = await goals
    .getByRole("button")
    .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await goals.getByRole("button", { name: "5 km" }).click();
  await expect(page.getByRole("heading", { name: "5 Kilometer" })).toBeVisible();
  await expect(page.getByText("Etwa 29 Minuten in deinem üblichen Tempo")).toBeVisible();
  await goals.getByRole("button", { name: "Frei" }).click();
  await expect(page.getByText(/in deinem üblichen Tempo/)).toHaveCount(0);
});

test("a run without permission for the location does not start", async ({ member: page }) => {
  await fill(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition: (_: unknown, onProblem: (problem: unknown) => void) => {
          window.setTimeout(() => onProblem({ code: 1, message: "User denied Geolocation" }), 50);
          return 1;
        },
        clearWatch: () => {},
      },
    });
  });
  await open(page, "/run", () => expect(button(page, "Lauf starten")).toBeVisible());
  await button(page, "Lauf starten").click();
  await expect(page.getByRole("alert")).toContainText("Alo darf deinen Standort nicht nutzen.");
  await expect(button(page, "Lauf starten")).toBeVisible();
});

test("a run in the list opens with its route and can be deleted", async ({ member: page }) => {
  const tables = await fill(page);
  await open(page, "/run", () =>
    expect(page.getByRole("heading", { name: "Letzte Läufe" })).toBeVisible(),
  );
  const rows = page.locator(".alo-run-list button");
  await expect(rows).toHaveCount(8);
  await button(page, "Weitere Läufe anzeigen").click();
  await expect(rows).toHaveCount(14);

  // The first ones have a route with distances, the old ones have nothing to draw.
  await rows.last().click();
  const run = page.getByRole("dialog");
  await expect(run).toContainText("Zu diesem Lauf ist keine Strecke gespeichert.");
  await page.keyboard.press("Escape");
  await rows.first().click();
  await expect(
    run.getByRole("img", { name: /^Deine Strecke mit 3 Kilometermarken/ }),
  ).toBeVisible();
  await expect(run.getByRole("listitem")).toHaveCount(4);

  await button(page, "Lauf löschen").click();
  await button(page, "Behalten").click();
  expect(tables.runs).toHaveLength(14);
  await button(page, "Lauf löschen").click();
  await button(page, "Löschen").click();
  await expect(run).toHaveCount(0);
  await expect(rows).toHaveCount(13);
  expect(tables.runs).toHaveLength(13);
});

for (const design of ["hig", "performance"])
  test(`a finished battle offers a rematch in words (${design})`, async ({ member: page }) => {
    await page.addInitScript((style) => localStorage.setItem("np-design-style", style), design);
    const { battles } = await fill(page);
    await open(page, `/battle/${battles[0].id}`, () =>
      expect(
        page.getByText("Du hast 2 Wiederholungen mehr geschafft.").filter({ visible: true }),
      ).toBeVisible(),
    );
    // The backend of these tests refuses it. That has to be said, not swallowed.
    await button(page, "Revanche").click();
    await expect(page.getByRole("alert")).toContainText(
      "Die Revanche konnte nicht gestartet werden.",
    );
    await expect(button(page, "Revanche")).toBeEnabled();
  });
