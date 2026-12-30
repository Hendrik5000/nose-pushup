import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** One table answers with an error until `broken` is set to false. */
async function unreliable(page: Page, table: string, methods: string[], status: number) {
  const state = { broken: true };
  await page.route(`**/rest/v1/${table}*`, (route) =>
    state.broken && methods.includes(route.request().method())
      ? route.fulfill({
          status,
          json: { message: "upstream error", code: "XX000" },
          headers: { "access-control-allow-origin": "*" },
        })
      : route.fallback(),
  );
  return state;
}

/** Without the open battle invitation, whose window lies over every page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  return tables;
}

const visible = (page: Page, text: string | RegExp) =>
  page.getByText(text).filter({ visible: true });

for (const { path, table, problem, content, never } of [
  {
    path: "/exercises",
    table: "exercises",
    problem: "Die Übungen konnten nicht geladen werden.",
    content: /^\d+ Treffer$/,
    never: "0 / 15",
  },
  {
    path: "/programs",
    table: "programs",
    problem: "Deine Programme konnten nicht geladen werden.",
    content: "Starter 14",
    never: "Andere Programme",
  },
  {
    path: "/calisthenics",
    table: "profiles",
    problem: "Dein Trainingsstand konnte nicht geladen werden.",
    content: "0 von 15 Skills gemeistert",
    never: "0 von 15 Skills gemeistert",
  },
  {
    path: "/health",
    table: "health_entries",
    problem: "Der Verlauf konnte nicht geladen werden.",
    content: /^4\.200$/,
    never: /Noch keine Werte für heute/,
  },
  {
    path: "/training",
    table: "profiles",
    problem: /^Dein Trainingsstand konnte nicht geladen werden\./,
    content: /Wiederholungen bis zum Tagesziel$|^Tagesziel erreicht$/,
    never: "Dein erster kurzer Trainingsplan",
  },
]) {
  test(`${path} says when it did not load, instead of showing an empty account`, async ({
    member: page,
  }) => {
    await fill(page);
    const backend = await unreliable(page, table, ["GET"], 400);
    await open(page, path, () => expect(visible(page, problem)).toBeVisible());
    await expect(visible(page, never)).toHaveCount(0);

    backend.broken = false;
    await visible(page, "Erneut versuchen").first().click();
    await expect(visible(page, content).first()).toBeVisible();
    await expect(visible(page, problem)).toHaveCount(0);
  });
}

test("a run finished without a connection is kept and sent later", async ({ member: page }) => {
  const tables = await fill(page);
  // The made-up project of these tests has no valid id, and without one Alo keeps nothing on the
  // device. Without the id the address counts, as it does for a real project.
  await page.route("**/supabase/backendScope.ts*", async (route) => {
    const response = await route.fetch();
    const original = await response.text();
    // Public coordinates now come from the shared resolver. Mask the ID only for
    // storage scoping, leaving the synthetic authentication fixture unchanged.
    const body = original.replace(
      /resolveSupabaseBackendScope\(\s*ALO_PUBLIC_BACKEND\s*\)/,
      "resolveSupabaseBackendScope({ ...ALO_PUBLIC_BACKEND, projectId: undefined })",
    );
    expect(body).not.toBe(original);
    await route.fulfill({ response, body });
  });
  await page.addInitScript(() => {
    // A fix every second, each about five metres further north.
    let step = 0;
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition: (onFix: (position: unknown) => void) =>
          window.setInterval(() => {
            step += 1;
            const coords = { latitude: 53.5 + step * 0.00005, longitude: 10, accuracy: 5 };
            onFix({ coords: { ...coords, speed: null }, timestamp: Date.now() });
          }, 1_000),
        clearWatch: (id: number) => window.clearInterval(id),
      },
    });
  });
  await open(page, "/run", () => expect(visible(page, "Letzte Läufe").first()).toBeVisible());
  const before = tables.runs.length;
  await visible(page, "Lauf starten").click();
  await expect(visible(page, /^0,0[2-9]/).first()).toBeVisible();

  await page.context().setOffline(true);
  await visible(page, "Beenden").click();
  await expect(visible(page, /^Auf diesem Gerät gespeichert\./)).toBeVisible();
  expect(tables.runs).toHaveLength(before);

  await page.context().setOffline(false);
  await expect(() => expect(tables.runs).toHaveLength(before + 1)).toPass();
  const saved = tables.runs[before] as { distance_m: number; created_at: string };
  expect(saved.distance_m).toBeGreaterThan(10);
  expect(Date.parse(saved.created_at)).toBeGreaterThan(Date.now() - 60_000);
});

test("finished Calisthenics sets survive a failed save and a reload", async ({ member: page }) => {
  const tables = await fill(page);
  const backend = await unreliable(page, "workouts", ["POST"], 400);
  const start = page.getByRole("button", { name: "Ersten Satz starten" });
  const stop = page.getByRole("button", { name: "Stopp" });
  await open(page, "/cali-workout/cali_planche_lean", async () => {
    await start.click();
    // The seconds to get into position can be skipped.
    await page.getByRole("button", { name: "Sofort starten" }).click();
    await expect(stop).toBeVisible();
    // Long enough for the first counted second.
    await page.waitForTimeout(2_500);
    await stop.click({ timeout: 1_000 });
  });
  await page.getByRole("button", { name: /^5 von 10/ }).click();
  await page.getByRole("button", { name: "Pause überspringen" }).click();

  const finish = page.getByRole("button", { name: "Training beenden (1 Satz)" });
  await finish.click();
  await expect(visible(page, /^Speichern hat nicht geklappt\./)).toBeVisible();

  await page.reload();
  await expect(visible(page, /Uhr, noch nicht gespeichert$/)).toBeVisible();
  backend.broken = false;
  const sets = () => tables.workouts.filter((row) => row.exercise_id === "cali_planche_lean");
  expect(sets()).toHaveLength(0);
  await finish.click();
  await expect(visible(page, /^1 Satz gespeichert$/)).toBeVisible();
  expect(sets()).toHaveLength(1);

  // Saved is saved: another visit starts without the old set.
  await page.reload();
  await expect(start).toBeVisible();
});

test("ending a program asks first, and the last day shows the certificate", async ({
  member: page,
}) => {
  const tables = await fill(page);
  const [program] = tables.user_programs;
  const days = tables.program_days.filter((row) => row.program_id === program.program_id);
  program.current_day = days.length;
  tables.user_program_days = days.slice(0, -1).map((row, index) => ({
    id: crypto.randomUUID(),
    user_id: program.user_id,
    user_program_id: program.id,
    day_index: index + 1,
    reps_done: 10,
    completed_at: new Date().toISOString(),
  }));
  const more = page.getByRole("button", { name: "Mehr zum Programm" });
  await open(page, "/programs", () => expect(more).toBeVisible());

  await more.click();
  await page.getByRole("menuitem", { name: "Programm beenden" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Weitermachen" }).click();
  await expect(question).toBeHidden();
  expect(tables.user_programs).toHaveLength(1);

  const backend = await unreliable(page, "user_program_days", ["POST"], 400);
  const done = page.getByRole("button", { name: /^(Tag erledigt|Ruhetag abhaken)$/ });
  await done.click();
  await expect(visible(page, /^Der Tag konnte nicht gespeichert werden\./)).toBeVisible();
  backend.broken = false;
  await done.click();
  await expect(page.getByRole("region", { name: "Programm abgeschlossen" })).toContainText(
    `Du hast alle ${days.length} Tage geschafft.`,
  );
  expect(program.completed_at).toBeTruthy();
});

test("a switch returns when its setting could not be saved", async ({ member: page }) => {
  await fill(page);
  await unreliable(page, "profiles", ["PATCH"], 400);
  const sound = page.getByRole("switch", { name: "Sound" });
  await open(page, "/settings/controls", () => expect(sound).toBeEnabled());
  await expect(sound).toBeChecked();
  await sound.click();
  await expect(visible(page, /^Nicht gespeichert\./)).toBeVisible();
  await expect(sound).toBeChecked();
});
