import { expect, test } from "./fixtures";

test("Alo Schach analyzes an editable photo position with real local Stockfish", async ({
  member: page,
}) => {
  await page.route("**/_serverFn/**", (route) =>
    (route.request().postData() ?? "").includes("chess")
      ? route.fulfill({
          json: { result: "<!doctype html><html><body><h1>Schach</h1></body></html>", context: {} },
        })
      : route.fallback(),
  );
  await page.goto("/games?game=chess");
  await page.getByRole("button", { name: "Stockfish Fotoanalyse öffnen" }).click();
  const panel = page.getByRole("dialog", { name: "Stockfish-Analyse" });
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("group", { name: "Schachbrett bearbeiten" }).getByRole("button"),
  ).toHaveCount(64);

  // Generate a harmless local PNG fixture. No photos or provider traffic leave this page.
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#b58863";
    context.fillRect(0, 0, 32, 32);
    return canvas.toDataURL("image/png");
  });
  await panel
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "test-board.png",
      mimeType: "image/png",
      buffer: Buffer.from(dataUrl.split(",")[1], "base64"),
    });
  await expect(panel.getByRole("img", { name: "Dein Schachbrettfoto" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "a8 Leer", exact: true })).toBeVisible();
  await panel.getByLabel("FEN-Figurenstellung (erstes Feld)").fill("7k/5Q2/6K1/8/8/8/8/8");
  await panel.getByRole("button", { name: "FEN übernehmen" }).click();
  await panel.getByRole("button", { name: "Stellung analysieren" }).click();
  await expect(panel.getByText(/^Bester Zug: [a-h][1-8][a-h][1-8][qrbn]?$/)).toBeVisible({
    timeout: 30000,
  });
  await expect(panel.getByText(/Matt 1/)).toBeVisible();
  await panel.getByRole("button", { name: "Analyse schließen" }).click();
  await expect(panel).toHaveCount(0);
  await expect(
    page.locator("iframe").contentFrame().getByRole("heading", { name: "Schach" }),
  ).toBeVisible();
});
