import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("undoing an Island focus stop never replaces a newer focus timer", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 780 });
  await open(page, "/training");
  const initial = await page.evaluate(async () => {
    const from = (path: string) => import(/* @vite-ignore */ path);
    const store = await from("/src/lib/local-store.ts");
    const { getAloOwner } = await from("/src/lib/alo-store.ts");
    const workout = await from("/src/lib/workout-session.ts");
    const focus = await from("/src/lib/focus-mode.ts");
    const owner = getAloOwner();
    const before = focus.startFocus();
    store.writeLocal("focus", before);
    const plan = { sets: 4, reps: 10, restSeconds: 60, title: null };
    const session = workout.finishWorkoutSet(
      workout.startWorkoutSet(workout.createWorkoutSession(plan)),
    );
    workout.writeWorkoutSession(
      localStorage,
      workout.workoutSessionStorageKey(owner, "pushup"),
      session,
    );
    workout.markWorkoutNow(owner, "pushup");
    dispatchEvent(new Event("alo-island-changed"));
    return before.endsAt as number;
  });
  const island = page.locator(".alo-island-tab");
  await expect(island).toContainText("1 weitere");
  await island.click();
  const panel = page.getByRole("dialog", { name: "Läuft gerade" });
  await panel.getByRole("button", { name: "Fokus beenden" }).click();
  await expect(panel).not.toContainText("Zeit zum Konzentrieren");
  const newer = await page.evaluate(async () => {
    const from = (path: string) => import(/* @vite-ignore */ path);
    const store = await from("/src/lib/local-store.ts");
    const focus = await from("/src/lib/focus-mode.ts");
    const next = {
      ...focus.startFocus(),
      endsAt: Date.now() + 15 * 60_000,
    };
    store.writeLocal("focus", next);
    dispatchEvent(new Event("alo-island-changed"));
    return next.endsAt as number;
  });
  expect(newer).not.toBe(initial);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(
    page.getByText("Die Fokuszeit wurde inzwischen geändert oder ist abgelaufen."),
  ).toBeVisible();
  expect(
    await page.evaluate(async () => {
      const from = (path: string) => import(/* @vite-ignore */ path);
      const store = await from("/src/lib/local-store.ts");
      return store.readLocal("focus", null)?.endsAt;
    }),
  ).toBe(newer);
});
