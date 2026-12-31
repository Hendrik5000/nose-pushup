import type { Page } from "@playwright/test";
import { open } from "./checks";
import { expect, test } from "./fixtures";

/** A synthetic account whose session remains valid on the deliberately future test date. */
async function atSeason(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(date));
  await page.addInitScript(() => {
    const id = "00000000-0000-4000-8000-000000000001";
    const expires = Math.floor(Date.now() / 1000) + 172800;
    const encode = (value: object) =>
      btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
    const user = {
      id,
      aud: "authenticated",
      role: "authenticated",
      email: "browser-test@example.test",
      app_metadata: {},
      user_metadata: { display_name: "Alex" },
      created_at: "2026-01-01T00:00:00Z",
      is_anonymous: false,
    };
    localStorage.setItem(
      "sb-alo-browser-test-auth-token",
      JSON.stringify({
        access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp: expires, role: "authenticated" })}.signature`,
        refresh_token: "refresh",
        expires_at: expires,
        expires_in: 172800,
        token_type: "bearer",
        user,
      }),
    );
    localStorage.setItem(`nose-push:tour-seen:v2:${id}`, "1");
  });
  await page.setViewportSize({ width: 390, height: 780 });
}

test("Alo New Year hint links to the real season page and the quiz saves progress", async ({
  guest,
}) => {
  await atSeason(guest, "2027-01-01T12:00:00+01:00");
  await open(guest, "/ai");
  await guest.getByRole("link", { name: "Zum Event" }).click();
  await expect(guest).toHaveURL(/\/season$/);
  const events = guest.getByRole("region", { name: "Alo-Events" });
  await expect(events).toContainText("Silvester 2027");
  await events.getByRole("button", { name: "Event spielen" }).click();
  const dialog = guest.getByRole("dialog");
  await dialog.getByRole("button", { name: "10", exact: true }).click();
  await expect(dialog).toContainText("Nicht ganz");
  await dialog.getByRole("button", { name: "12", exact: true }).click();
  await expect(dialog).toContainText("1/5 gelöst");
  await dialog.getByRole("button", { name: /Feuerwerk starten/ }).click();
  await expect(dialog).toContainText("🎆✨🎇✨🎆");
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await open(guest, "/season");
  await events.getByRole("button", { name: "Event spielen" }).click();
  await expect(dialog).toContainText("1/5 gelöst");
});

test("Easter hunt is playable on the season page and remembers found eggs", async ({ guest }) => {
  await atSeason(guest, "2027-03-28T12:00:00+02:00");
  await open(guest, "/season");
  await guest.getByRole("button", { name: "Event spielen" }).click();
  const dialog = guest.getByRole("dialog");
  await expect(dialog).toContainText("Ostern 2027");
  for (let i = 1; i <= 16; i++) {
    await dialog.getByRole("button", { name: `Feld ${i}`, exact: true }).click();
  }
  await expect(dialog).toContainText("Alle Eier gefunden!");
  await expect(dialog).toContainText("6/6 gefunden");
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await open(guest, "/season");
  await guest.getByRole("button", { name: "Event spielen" }).click();
  await expect(dialog).toContainText("6/6 gefunden");
});

test("Advent calendar opens only doors released on the Berlin date", async ({ guest }) => {
  await atSeason(guest, "2027-12-05T12:00:00+01:00");
  await open(guest, "/season");
  await guest.getByRole("button", { name: "Event spielen" }).click();
  const dialog = guest.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Türchen 6, noch geschlossen" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Türchen 5", exact: true }).click();
  await expect(dialog).toContainText("1/24 geöffnet");
  await expect(dialog).toContainText("Winterlichter");
});
