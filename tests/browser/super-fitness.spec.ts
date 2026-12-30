import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

for (const scheme of ["light", "dark"] as const) {
  test(`a boss falls to trainings that were really saved, ${scheme}`, async ({ member: page }) => {
    const tables = await fillAccount(page);
    tables.postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "/tools?tool=boss");
    const tool = page.getByRole("dialog", { name: "Boss-Kampf" });
    await expect(tool.getByRole("button", { name: /^Ausreden-Golem/ })).toBeDisabled();
    await shot(page, `boss-list-${scheme}`);
    await tool.getByRole("button", { name: /^Sofa-Schleim/ }).click();
    const life = tool.getByRole("progressbar", { name: "Leben von Sofa-Schleim" });
    await expect(life).toHaveAttribute("aria-valuenow", "60");
    expect(await problems(page)).toEqual([]);
    const later = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
    const saved = { ...tables.workouts[0], exercise_id: "pushup" };
    tables.workouts.unshift({ ...saved, id: "hit-1", count: 25, created_at: later(1) });
    await page.reload();
    await expect(life).toHaveAttribute("aria-valuenow", "35");
    await expect(tool.getByText("−25", { exact: true }).last()).toBeVisible();
    await shot(page, `boss-fight-${scheme}`);
    tables.workouts.unshift({ ...saved, id: "hit-2", count: 40, created_at: later(2) });
    await page.reload();
    await expect(tool.getByText("Besiegt", { exact: true })).toBeVisible();
    await tool.getByRole("button", { name: "Nächster Gegner" }).click();
    await expect(tool.getByRole("button", { name: /^Ausreden-Golem/ })).toBeEnabled();
    await expect(tool.getByRole("button", { name: /1-mal besiegt/ })).toBeVisible();
  });

  test(`the character grows and is worn on the profile, ${scheme}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    await open(page, "/profile");
    await page.getByRole("button", { name: "Charakter", exact: true }).click();
    const tool = page.getByRole("dialog", { name: "Dein Charakter" });
    await expect(tool.getByText("Weg der Stärke")).toBeVisible();
    await shot(page, `life-${scheme}`);
    await tool.locator("summary", { hasText: "Stärke" }).click();
    await expect(tool.getByText("96 Trainings")).toBeVisible();
    await tool.getByRole("button", { name: "Rahmen Stärke", exact: true }).click();
    await tool.getByRole("button", { name: "Stärke in Bronze", exact: true }).click();
    await expect(tool.getByRole("button", { name: /Intelligenz in Gold, ab/ })).toBeDisabled();
    expect(await problems(page)).toEqual([]);
    await shot(page, `life-rewards-${scheme}`);
    await page.keyboard.press("Escape");
    const hero = page.locator(".alo-profile-hero");
    await expect(hero.locator("[data-life-frame='frame-strength']")).toBeVisible();
    await expect(hero.getByText("Stärke in Bronze")).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await hero.scrollIntoViewIfNeeded();
    await shot(page, `life-profile-${scheme}`);
  });

  test(`the body turns and names its muscles, ${scheme}`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "/tools?tool=muscles");
    const tool = page.getByRole("dialog", { name: "Muskelkarte" });
    await expect(tool.getByRole("img")).toHaveAttribute("aria-label", /Brust heute trainiert/);
    await shot(page, `muscles-front-${scheme}`);
    await tool.getByRole("button", { name: "Rücken" }).click();
    await expect(tool.getByRole("slider", { name: "Körper drehen" })).toHaveAttribute(
      "aria-valuetext",
      "von hinten",
    );
    await expect(tool.getByRole("link", { name: "Dead Hang starten" })).toBeVisible();
    await shot(page, `muscles-back-${scheme}`);
    // Turned back by hand, the chest can be tapped on the body itself.
    await tool.getByRole("slider", { name: "Körper drehen" }).fill("0");
    await tool.locator("ellipse[data-muscle='chest']").last().click();
    await expect(tool.getByRole("button", { name: "Brust" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await problems(page)).toEqual([]);
  });
}

test("the wheel ends with a training that can be started", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/tools?tool=wheel");
  const tool = page.getByRole("dialog", { name: "Glücksrad" });
  await expect(tool.getByRole("button", { name: "Schwer" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await tool.getByRole("button", { name: "Drehen", exact: true }).click();
  await expect(tool.getByRole("status").getByText("Es dreht sich …")).toBeVisible();
  const go = tool.getByRole("link", { name: "Los geht’s" });
  await expect(go).toBeVisible();
  await shot(page, "wheel");
  expect(await problems(page)).toEqual([]);
  await go.click();
  await expect(page).toHaveURL(/\/workout\/\w+\?.*sets=\d/);
  await expect(tool).toBeHidden();
});

test("a capsule stays closed until its day", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.clock.setFixedTime(new Date("2026-05-10T12:00:00"));
  await page.goto("/tools?tool=capsule");
  const tool = page.getByRole("dialog", { name: "Zeitkapsel" });
  await tool.getByRole("textbox").fill("Schaffst du jetzt 50 Liegestütze?");
  await tool.getByRole("button", { name: "Verschließen" }).click();
  await expect(tool.getByText("Noch 365 Tage")).toBeVisible();
  await expect(tool.getByText("Schaffst du jetzt")).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
  await shot(page, "capsule");
  // The day has come: the same capsule, written a year earlier.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.includes("alo-list-capsule"))!;
    localStorage.setItem(
      key,
      localStorage.getItem(key)!.replace("2026-05-10", "2025-05-10").replace("2027", "2026"),
    );
  });
  await page.reload();
  await tool.getByRole("button", { name: /Jetzt öffnen/ }).click();
  await expect(tool.getByText("Schaffst du jetzt 50 Liegestütze?")).toBeVisible();
  await shot(page, "capsule-letter");
});

test("the own best set runs along as a ghost", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await page.setViewportSize({ width: 320, height: 700 });
  await page.clock.install();
  await open(page, "/workout/pushup");
  const surface = page.locator("button.training-session-stage");
  const set = async (reps: number, pause: number) => {
    await surface.click();
    const running = page.locator(".alo-workout-ring[data-kind='active']");
    while (!(await running.isVisible())) await page.clock.runFor(500);
    for (let rep = 0; rep < reps; rep++) {
      await page.clock.runFor(pause);
      await surface.click();
    }
  };
  await set(3, 1000);
  await expect(page.locator(".ghost-track")).toHaveCount(0);
  await page.getByRole("button", { name: "Einheit speichern" }).click();
  await page.getByRole("button", { name: /Überspringen|Ohne/ }).click();
  await page.getByRole("button", { name: "Neues Training" }).click();
  await set(2, 600);
  const ghost = page.locator(".ghost-track");
  await expect(ghost).toContainText("1 vor deinem Geist");
  await page.clock.runFor(2500);
  await expect(ghost).toContainText("1 hinter deinem Geist");
  expect(await problems(page)).toEqual([]);
  await shot(page, "ghost");
  for (let rep = 0; rep < 2; rep++) {
    await surface.click();
    await page.clock.runFor(600);
  }
  await expect(ghost).toContainText("dein Geist ist geschlagen");
});
