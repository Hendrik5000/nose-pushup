import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("Ghost Mode restores the private account's exercise timing on another device", async ({
  member: page,
}) => {
  const account = "00000000-0000-4000-8000-000000000001";
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  let reads = 0;
  let foreign = false;
  await page.route("**/rest/v1/rpc/alo_workout_ghost_best_for_owner", (route) => {
    const body = route.request().postDataJSON() as {
      p_expected_user: string;
      p_exercise_id: string;
    };
    reads += 1;
    foreign ||= body.p_expected_user !== account || body.p_exercise_id !== "pushup";
    return route.fulfill({
      json: {
        date: "2026-12-30T12:00:00Z",
        marks: [1000, 2000, 3000, 4000],
        workoutId: "00000000-0000-4000-8000-000000000011",
      },
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/workout/pushup?mode=nose");
  await expect(
    page.getByText("Ghost-Modus: Dein bisheriger Satz mit 4 Wiederholungen"),
  ).toBeVisible();
  expect(reads).toBeGreaterThan(0);
  expect(foreign).toBe(false);
  await open(page, "/workout/pushup?mode=manual");
  await expect(page.getByText(/Ghost-Modus:/)).toHaveCount(0);
});
