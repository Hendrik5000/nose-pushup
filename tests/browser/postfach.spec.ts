import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

async function inbox(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  await open(page, "/postfach");
  return tables;
}
const past = (page: Page) => page.getByRole("region", { name: "Verlauf" });

test("a message offers its rare actions in one menu that the keyboard can use", async ({
  member: page,
}) => {
  await inbox(page);
  const more = page.getByRole("button", { name: "Mehr zu „Verpasster Anruf“" });
  await more.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Meldung kopieren" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Meldung löschen" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(past(page).getByText("Verpasster Anruf")).toHaveCount(0);
  await expect(past(page).getByRole("heading", { name: "Battle angenommen" })).toBeVisible();
});

test("the history is emptied only after a second tap", async ({ member: page }) => {
  await inbox(page);
  await page.getByRole("button", { name: "Verlauf leeren" }).click();
  const ask = page.getByRole("region", { name: "Verlauf leeren bestätigen" });
  await expect(ask.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await expect(past(page).getByText("Verpasster Anruf")).toBeVisible();
  await ask.getByRole("button", { name: "Entfernen" }).click();
  await expect(past(page).getByText("Verpasster Anruf")).toHaveCount(0);
});

test("a request stands in one piece at 320 px, also in a wide font", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await inbox(page);
  await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
  const title = page.getByRole("heading", { name: "Freundschaftsanfrage" });
  await expect(title).toBeVisible();
  const lines = await title.evaluate(
    (node) => node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight),
  );
  expect(Math.round(lines)).toBe(1);
  await expect(page.getByTestId("my-friend-code")).toHaveText("ANNA-42KM");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});
