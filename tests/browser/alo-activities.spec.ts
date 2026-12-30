import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";
for (const width of [320, 390, 1280]) {
  test("Mira activities prepare drafts at " + width + "px", async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/ai");
    const plus = page.getByLabel("Anhänge und Werkzeuge öffnen");
    await plus.click();
    await page.getByRole("button", { name: "Mira Mysteries" }).click();
    const dialog = page.getByRole("dialog", { name: "Mira Mysteries" });
    for (let i = 1; i <= 3; i++) await dialog.getByText("Spur " + i + " untersuchen").click();
    await dialog.getByText("Nach allen Spuren beschuldigen").click();
    await expect(dialog.getByText(/Fall gelöst/)).toBeVisible();
    await page.keyboard.press("Escape");
    await plus.click();
    await page.getByRole("button", { name: "Mira Debate" }).click();
    await page.getByLabel("Streitfrage").fill("Bahn oder Rad?");
    await page.getByText("Debatte im Chat vorbereiten").click();
    await expect(page.locator("textarea:visible").first()).toHaveValue(
      /Debatte zu .*Bahn oder Rad/,
    );
  });
}

test("Nexus keeps party invitations in the composer and local votes out of the chat", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await open(page, "/chat");
  await page
    .getByRole("complementary", { name: "Chats und Räume" })
    .getByRole("button", { name: /Frühsport Blankenese/ })
    .click();
  await expect(page.locator(".nx-row").first()).toBeVisible();
  const original = tables.messages.length;
  await page.getByRole("button", { name: /Chat-Info öffnen/ }).click();
  const info = page.getByRole("dialog", { name: /Frühsport/ });
  await expect(info.getByText("Duo Space")).toHaveCount(0);
  await info.getByText("Blind Vote · lokal").click();
  await info.getByLabel("Ja-oder-Nein-Frage").fill("Spielen?");
  await info.getByText("Abstimmung starten").click();
  for (const choice of ["Ja", "Nein", "Ja"]) {
    await info.getByText(/Gerät weitergeben/).click();
    await info.getByRole("button", { name: choice, exact: true }).click();
  }
  await expect(info.getByText("Ja 2 · Nein 1")).toBeVisible();
  await info.getByText("Hangout & Alo Party").click();
  await info.getByText("Neuer Raumcode").click();
  await info.getByText("Einladung vorbereiten", { exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nachricht in Nexus Chat" })).toHaveValue(
    /^Alo Party · Raumcode [A-F0-9]{6}/,
  );
  expect(tables.messages.length).toBe(original);
});
