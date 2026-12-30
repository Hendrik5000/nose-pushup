import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("counting by touch and by keyboard, correcting, removing a set and taking that back", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const surface = page.getByRole("button", { name: /^Wiederholung zählen/ });
  await open(page, "/cali-workout/cali_pseudo_pushup", async () => {
    await page.getByRole("button", { name: "Ersten Satz starten" }).click();
    await expect(surface).toBeVisible();
  });

  // One touch is one repetition, also where a click follows the pointer.
  await surface.click();
  await surface.click();
  await expect(surface).toHaveAccessibleName("Wiederholung zählen, bisher 2");
  await surface.press("Enter");
  await surface.press("Space");
  await expect(surface).toHaveAccessibleName("Wiederholung zählen, bisher 4");

  await page.getByRole("button", { name: "Satz beenden" }).click();
  await page.getByRole("button", { name: "Eins mehr" }).click();
  await page.getByRole("button", { name: /^8 von 10/ }).click();
  await page.getByRole("button", { name: "Pause 15 Sekunden kürzer" }).click();
  await expect(page.getByText("Pause 1:15")).toBeVisible();

  const set = page.getByRole("listitem").filter({ hasText: "Anstrengung 8 von 10" });
  await expect(set).toContainText("5 Wdh.");
  await page.getByRole("button", { name: "Satz 1 entfernen" }).click();
  await expect(set).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(set).toHaveCount(1);

  await page.getByRole("button", { name: "Training beenden (1 Satz)" }).click();
  await expect(page.getByText("1 Satz gespeichert", { exact: true })).toBeVisible();
  const saved = tables.workouts.filter((row) => row.exercise_id === "cali_pseudo_pushup");
  expect(saved.map((row) => row.count)).toEqual([5]);
});

test("a set without a single repetition is not kept", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  const start = page.getByRole("button", { name: "Ersten Satz starten" });
  await open(page, "/cali-workout/cali_pseudo_pushup", () => start.click());
  await page.getByRole("button", { name: "Satz beenden" }).click();
  await expect(start).toBeVisible();
});
