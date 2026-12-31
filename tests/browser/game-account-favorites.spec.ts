import { open } from "./checks";
import { expect, test } from "./fixtures";

test("marking a game favorite works in the catalog and preserves local game history", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const marker = "game-favorites-fixture-seeded";
    if (localStorage.getItem(marker)) return;
    localStorage.setItem(marker, "1");
    const id = "00000000-0000-4000-8000-000000000001";
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `alo-local:private-engagement:v2:${scope}:${id}:game-extras`,
        JSON.stringify({
          lastPlayed: { chess: "2026-01-01T10:00:00.000Z" },
          sessionCounts: { chess: 21 },
          favorites: ["retired"],
        }),
      );
    }
  });
  await open(page, "/games");
  await page.getByRole("button", { name: "Alo Schach als Spielfavorit merken" }).click();
  await expect(
    page.getByRole("button", { name: "Alo Schach aus Spielfavoriten entfernen" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Favoriten", exact: true }).click();
  await expect(page.getByText("Spielfavoriten · bisher lokal bestätigt")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Alo Schach aus Spielfavoriten entfernen" }),
  ).toBeVisible();
  const stored = await page.evaluate(() => {
    const rows = Object.keys(localStorage)
      .filter(
        (key) => key.startsWith("alo-local:private-engagement:v2:") && key.endsWith(":game-extras"),
      )
      .map((key) => JSON.parse(localStorage.getItem(key)!));
    return rows.find((row) => row.favorites?.includes("chess"));
  });
  expect(stored).toEqual({
    lastPlayed: { chess: "2026-01-01T10:00:00.000Z" },
    sessionCounts: { chess: 21 },
    favorites: ["retired", "chess"],
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Alo Schach aus Spielfavoriten entfernen" }),
  ).toHaveAttribute("aria-pressed", "true");
});
