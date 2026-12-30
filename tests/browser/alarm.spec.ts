import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const wheel = (page: Page, name: "Stunde" | "Minute") => page.getByRole("spinbutton", { name });
/** The number that stands in the middle of the wheel, as someone looking at it sees it. */
const shown = (page: Page, name: "Stunde" | "Minute") =>
  wheel(page, name).evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2)?.textContent;
  });

test.beforeEach(async ({ member: page }) => {
  await fillAccount(page).then((tables) => (tables.postfach_items = []));
});

test("the time is typed, stepped, tapped and turned, always in 24 hours", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page, "/alarm");
  await expect.poll(() => shown(page, "Stunde")).toBe("07");

  await wheel(page, "Stunde").focus();
  await page.keyboard.type("22");
  await expect(wheel(page, "Stunde")).toHaveAttribute("aria-valuenow", "22");
  await expect.poll(() => shown(page, "Stunde")).toBe("22");
  // Past midnight the clock goes on.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => shown(page, "Stunde")).toBe("00");

  // Turning by hand stops at a whole number, and that number counts.
  await wheel(page, "Minute").hover();
  await page.mouse.wheel(0, 400);
  await expect(wheel(page, "Minute")).not.toHaveAttribute("aria-valuenow", "0");
  await expect
    .poll(async () => Number(await shown(page, "Minute")))
    .toBe(Number(await wheel(page, "Minute").getAttribute("aria-valuenow")));

  await wheel(page, "Minute").press("Home");
  await expect.poll(() => shown(page, "Minute")).toBe("00");
  await wheel(page, "Minute").getByText("01", { exact: true }).dispatchEvent("click");
  await expect.poll(() => shown(page, "Minute")).toBe("01");
});

test("there is a button only while something is unsaved", async ({ member: page }) => {
  await open(page, "/alarm");
  const save = page.getByRole("button", { name: "Wecker speichern" });
  await page.getByRole("switch", { name: "Wecker einschalten" }).click();
  await save.click();
  await expect(page.getByText("Gespeichert: täglich 07:00 Uhr · Ein")).toBeVisible();
  await expect(save).toHaveCount(0);

  await wheel(page, "Stunde").press("9");
  await expect(page.getByText("Deine Änderungen sind noch nicht gespeichert.")).toBeVisible();
  await page.getByRole("button", { name: "Änderungen verwerfen" }).click();
  await expect.poll(() => shown(page, "Stunde")).toBe("07");
  await expect(save).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Gespeichert: täglich 07:00 Uhr · Ein")).toBeVisible();
});

test("a ringing alarm offers to get up, to snooze and to switch it off", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.clock.install({ time: new Date(2026, 11, 30, 6, 59, 30) });
  await open(page, "/alarm");
  await page.getByRole("switch", { name: "Wecker einschalten" }).click();
  await page.getByRole("button", { name: "Wecker speichern" }).click();
  await page.clock.runFor(45_000);
  const ringing = page.getByRole("alert").filter({ hasText: "Zeit aufzustehen" });
  await expect(ringing).toContainText("07:00");
  for (const name of ["5 Min. schlummern", "Wecker ausschalten"])
    await expect(ringing.getByRole("button", { name })).toBeVisible();
  await ringing.getByRole("button", { name: "Aufgestanden" }).click();
  await expect(ringing).toHaveCount(0);
  await expect(page.getByText("Gespeichert: täglich 07:00 Uhr · Ein")).toBeVisible();
});

test("weekdays are chosen one by one or as a set, and without a day nothing is saved", async ({
  member: page,
}) => {
  // A Friday evening.
  await page.clock.install({ time: new Date(2026, 0, 9, 22, 0) });
  await open(page, "/alarm");
  await page.getByRole("switch", { name: "Wecker einschalten" }).click();
  await page.getByRole("button", { name: "Mo bis Fr" }).click();
  await expect(page.getByRole("button", { name: "Samstag" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByText("Nach dem Speichern klingelt er in 2 Tagen 9 Std.")).toBeVisible();
  await page.getByRole("button", { name: "Wecker speichern" }).click();
  await expect(page.getByText("Gespeichert: Montag bis Freitag 07:00 Uhr · Ein")).toBeVisible();
  await expect(page.getByText("Für 8 Stunden Schlaf geht es um 23:00 Uhr ins Bett.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Mo bis Fr" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const day of ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"])
    await page.getByRole("button", { name: day }).click();
  await expect(page.getByText("Noch kein Tag gewählt")).toBeVisible();
  await page.getByRole("button", { name: "Wecker speichern" }).click();
  await expect(page.getByText("Wähle zuerst mindestens einen Tag.")).toBeVisible();
  await expect(page.getByText("Gespeichert: Montag bis Freitag 07:00 Uhr · Ein")).toBeVisible();
});
