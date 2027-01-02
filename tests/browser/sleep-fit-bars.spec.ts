import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("sleep comparison bars retain the actual repetition ratio across mobile widths", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  const owner = "00000000-0000-4000-8000-000000000001";
  tables.postfach_items = [];
  const days = Array.from({ length: 6 }, (_, index) => {
    const at = new Date();
    at.setUTCDate(at.getUTCDate() - 15 + index);
    at.setUTCHours(12, 0, 0, 0);
    return at.toISOString();
  });
  const workouts = days.map((created_at, index) => ({
    id: "00000000-0000-4000-8100-" + String(index + 1).padStart(12, "0"),
    user_id: owner,
    exercise_id: index === 1 ? "cali_pseudo_pushup" : "pushup",
    created_at,
    count: index < 3 ? 30 : 20,
  }));
  tables.workouts = [
    ...workouts,
    {
      ...workouts[0],
      id: "00000000-0000-4000-8100-000000000007",
      exercise_id: "plank",
      count: 1000,
    },
  ];
  tables.health_entries = days.map((created, index) => ({
    user_id: owner,
    day: created.slice(0, 10),
    sleep_min: index < 3 ? 480 : 360,
  }));
  const before = JSON.stringify([tables.workouts, tables.health_entries]);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/tools");
  await page.getByRole("searchbox", { name: "Werkzeuge filtern" }).fill("Schlaf");
  await page.getByRole("button", { name: "Schlaf und Training öffnen", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Schlaf und Training" });
  await expect(
    dialog.getByText(
      "Nach mindestens 7 Stunden Schlaf schaffst du im Schnitt 50 % mehr Wiederholungen.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(dialog.getByText("3 Trainingstage", { exact: true })).toHaveCount(2);
  const tracks = dialog.locator(".tool-compare-track");
  const bars = tracks.locator("i");
  await expect(bars).toHaveCount(2);
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(async () => {
        const lengths = await bars.evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().width),
        );
        return lengths[0] > 4 ? lengths[1] / lengths[0] : 0;
      })
      .toBeCloseTo(2 / 3, 1);
    const trackWidths = await tracks.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().width),
    );
    expect(trackWidths[0]).toBeCloseTo(trackWidths[1], 0);
    await expect(dialog.getByText("30", { exact: true })).toBeVisible();
    await expect(dialog.getByText("20", { exact: true })).toBeVisible();
  }
  expect(JSON.stringify([tables.workouts, tables.health_entries])).toBe(before);
});
