import { open } from "./checks";
import { expect, test } from "./fixtures";

test("dashboard and weekly view share Workspace tasks without silently moving legacy entries", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const marker = "dashboard-workspace-fixture-seeded";
    if (localStorage.getItem(marker)) return;
    localStorage.setItem(marker, "1");
    const id = "00000000-0000-4000-8000-000000000001";
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `np-tasks:v2:${scope}:${id}`,
        JSON.stringify([
          {
            id: "task-legacy",
            title: "Alte Aufgabe",
            done: false,
            createdAt: "2026-01-01T10:00:00.000Z",
          },
        ]),
      );
      localStorage.setItem(
        `alo-workspace:v2:${scope}:${id}`,
        JSON.stringify([
          {
            id: "mira-task",
            kind: "task",
            body: { title: "Mira-Aufgabe", done: false, source: "Mira", note: "Behalten" },
            updatedAt: "2026-01-01T10:00:00.000Z",
            revision: 1,
            dirty: false,
            deleted: false,
          },
        ]),
      );
    }
  });
  await open(page, "/dashboard");
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  const panel = page.getByRole("region", { name: "Widget-Seiten" });
  await panel.getByRole("button", { name: /School Space/ }).click();
  await page.getByRole("button", { name: "Fertig", exact: true }).click();
  const card = page.getByRole("region", { name: "Aufgaben — deine eigene To-do-Liste" });
  const week = page.getByRole("region", {
    name: "Wochenblick — kommende Termine und offene Aufgaben",
  });
  await expect(card.getByText("Alte Aufgabe", { exact: true })).toBeVisible();
  await expect(card.getByText("Mira-Aufgabe", { exact: true })).toBeVisible();
  await expect(week.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "2");
  await expect(card.getByText("Nur dieses Gerät", { exact: true })).toHaveCount(1);

  await card.getByLabel("Titel der Aufgabe").fill("Neue Aufgabe");
  await card.getByRole("button", { name: "Eintragen", exact: true }).click();
  await expect(card.getByText("Neue Aufgabe", { exact: true })).toBeVisible();
  await expect(week.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");
  await card
    .getByRole("checkbox", { name: 'Aufgabe "Mira-Aufgabe" als erledigt markieren' })
    .check();
  await expect(week.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  const checkWorkspace = () =>
    page.evaluate(() => {
      const owned = Object.keys(localStorage)
        .filter(
          (key) =>
            key.startsWith("alo-workspace:v2:") &&
            key.endsWith("00000000-0000-4000-8000-000000000001"),
        )
        .map(
          (key) =>
            JSON.parse(localStorage.getItem(key)!) as {
              id: string;
              body: Record<string, unknown>;
            }[],
        )
        .find((rows) => rows.some((row) => row.body.title === "Neue Aufgabe"));
      const mira = owned?.find((row) => row.id === "mira-task");
      return {
        newStored: owned?.some((row) => row.body.title === "Neue Aufgabe"),
        oldImported: owned?.some((row) => row.id === "dashboard-legacy:task-legacy"),
        completed: mira?.body.done,
        completedAt: typeof mira?.body.taskCompletedAt === "string",
        keptNote: mira?.body.note,
      };
    });
  await expect.poll(checkWorkspace).toEqual({
    newStored: true,
    oldImported: false,
    completed: true,
    completedAt: true,
    keptNote: "Behalten",
  });

  await card.getByRole("button", { name: "In Arbeitsbereich übernehmen" }).click();
  await expect(card.getByText(/Cloud-Abgleich ist aus/)).toBeVisible();
  await expect.poll(checkWorkspace).toMatchObject({ oldImported: false });
  await card.getByRole("button", { name: "Übernahme bestätigen (1)", exact: true }).click();
  await expect(card.getByText("Nur dieses Gerät", { exact: true })).toHaveCount(0);
  await expect.poll(checkWorkspace).toMatchObject({ oldImported: true });
  await expect(card.getByText("Alte Aufgabe", { exact: true })).toHaveCount(1);
  await expect(week.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");

  await page.reload();
  await expect(card.getByText("Alte Aufgabe", { exact: true })).toHaveCount(1);
  await expect(card.getByText("Neue Aufgabe", { exact: true })).toBeVisible();
  await expect(week.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");
});
