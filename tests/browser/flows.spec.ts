import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

/** A single exercise, no history, and a workouts table that answers with `status`. */
async function mockWorkouts(page: Page, status: number) {
  const saved: Record<string, unknown>[] = [];
  await page.route("**/rest/v1/**", (route) => {
    const request = route.request();
    const table = new URL(request.url()).pathname.split("/").pop();
    if (table === "workouts" && request.method() === "POST") {
      saved.push(request.postDataJSON());
      return status < 400
        ? route.fulfill({ status, headers, body: "" })
        : route.fulfill({ status, headers, json: { message: "rejected", code: "42501" } });
    }
    if (table === "exercises" && request.method() === "GET")
      return route.fulfill({
        headers,
        json: [{ id: "pushup", name: "Liegestütze", icon: "💪", unit: "reps", detection: "touch" }],
      });
    if (table === "workouts" && request.method() === "GET")
      return route.fulfill({ headers, json: [] });
    return route.fallback();
  });
  return saved;
}

async function enterTwelveReps(page: Page) {
  await page.goto("/workout/pushup?mode=manual");
  await page.getByRole("spinbutton", { name: "Anzahl der Liegestütze" }).fill("11");
  await page.getByRole("button", { name: "Eine Wiederholung mehr" }).click();
  await page.getByRole("button", { name: /speichern/i }).click();
  await page.getByRole("button", { name: /^6 von 10/ }).click();
}

test("a manual workout is saved exactly once with its count", async ({ member: page }) => {
  const saved = await mockWorkouts(page, 201);
  await enterTwelveReps(page);
  await expect(page.getByText(/Neuer Bestwert: 12/).first()).toBeVisible();
  const result = page.getByRole("region", { name: "Ergebnis" });
  await expect(result).toContainText("Neuer Bestwert");
  await expect(result.getByText("12", { exact: true })).toBeVisible();
  await expect(result).toContainText("6 von 10");
  const picture = page.waitForEvent("download");
  await result.getByRole("button", { name: "Ergebnis teilen" }).click();
  expect((await picture).suggestedFilename()).toBe("alo-trainingskarte.png");
  expect(saved).toHaveLength(1);
  expect([saved[0]].flat()[0]).toMatchObject({ exercise_id: "pushup", count: 12, rpe: 6 });
});

test("a rejected workout stays on screen and says so", async ({ member: page }) => {
  await mockWorkouts(page, 403);
  await enterTwelveReps(page);
  await expect(page.getByText(/Speichern fehlgeschlagen/).first()).toBeVisible();
  // The number stays, and so does the way back to it.
  await expect(page.getByRole("region", { name: "Anstrengung" })).toContainText("12");
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Anzahl der Liegestütze" })).toHaveValue("12");
});

test("a task survives a reload and can be completed", async ({ member: page }) => {
  const openTasks = async () => {
    await page.goto("/tools");
    await page.getByRole("button", { name: "Tagesübersicht öffnen", exact: true }).click();
  };
  await openTasks();
  const save = page.getByRole("button", { name: "Aufgabe speichern" });
  await expect(save).toBeDisabled();
  await page.getByRole("textbox", { name: "Neue Aufgabe" }).fill("Schuhe putzen");
  await save.click();
  const done = page.getByRole("checkbox", { name: "Schuhe putzen erledigt" });
  await expect(done).toBeVisible();
  await openTasks();
  await expect(done).not.toBeChecked();
  await done.click();
  await openTasks();
  await expect(done).toBeChecked();
});

test("Mira only enables sending once there is a question", async ({ member: page }) => {
  await page.goto("/ai");
  const question = page.getByRole("textbox", { name: "Deine Frage an Mira" });
  const send = page.getByRole("button", { name: "Nachricht senden" });
  await expect(send).toBeDisabled();
  await question.fill("   ");
  await expect(send).toBeDisabled();
  await question.fill("Was steht heute an?");
  await expect(send).toBeEnabled();
  const composer = (await question.boundingBox())!;
  const dock = (await page.getByRole("navigation", { name: "Alo-Dock" }).boundingBox())!;
  expect(composer.y + composer.height).toBeLessThanOrEqual(dock.y);
});
