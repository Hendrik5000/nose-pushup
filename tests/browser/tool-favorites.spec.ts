import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("six chosen tools stay at the top after reload, without pinning admin or other account data", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/tools");
  await page.getByRole("button", { name: "Werkzeugfavoriten bearbeiten" }).click();
  const names = [
    "Maximalkraft",
    "PDF-Studio",
    "Kochbuch",
    "QR und Barcode",
    "Lernraum",
    "Aufwärmen",
  ];
  for (const name of names) {
    await page.getByRole("button", { name: `${name} als Werkzeugfavorit anheften` }).click();
  }
  await page.getByRole("button", { name: "Muskelkarte als Werkzeugfavorit anheften" }).click();
  await expect(
    page.getByText("Maximal sechs Werkzeugfavoriten möglich.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Werkzeugfavoriten fertig bearbeiten" }).click();
  const shelf = page.getByRole("region", { name: "Favoriten", exact: true });
  await expect(shelf.getByRole("button")).toHaveCount(6);
  await page.reload();
  await expect(shelf.getByRole("button")).toHaveCount(6);
  await shelf.getByRole("button", { name: "Maximalkraft aus Favoriten öffnen" }).click();
  await expect(page.getByRole("dialog", { name: "Maximalkraft" })).toBeVisible();
  await page
    .getByRole("dialog", { name: "Maximalkraft" })
    .getByRole("button", { name: "Schließen" })
    .click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  const scope = await page.evaluate(async () => {
    const from = (path: string) => import(/* @vite-ignore */ path);
    const store = await from("/src/lib/alo-store.ts");
    const favorites = await from("/src/lib/tool-favorites.ts");
    const owner = store.getAloOwner();
    if (!owner) throw new Error("Missing synthetic owner");
    const epoch = store.getAloOwnerEpoch();
    const other = "synthetic-other-owner";
    const otherKey = favorites.toolFavoritesKey(other);
    localStorage.setItem(otherKey, '["cards"]');
    let blocked = 0;
    const invalid: [string, number, string][] = [
      [other, epoch, "qr"],
      [owner, epoch + 1, "qr"],
      [owner, epoch, "darts"],
    ];
    for (const [id, generation, tool] of invalid) {
      try {
        favorites.toggleToolFavorite(id, generation, tool);
      } catch {
        blocked++;
      }
    }
    return {
      blocked,
      other: localStorage.getItem(otherKey),
      own: favorites.readToolFavorites(owner, epoch),
    };
  });
  expect(scope.blocked).toBe(3);
  expect(scope.other).toBe('["cards"]');
  expect(scope.own).toEqual(["max", "pdf", "recipes", "qr", "study", "warmup"]);
});
