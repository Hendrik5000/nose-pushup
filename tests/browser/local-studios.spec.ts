import { test, expect } from "./fixtures";
import { PDFDocument } from "pdf-lib";
import { studios, type Tool } from "../../src/lib/studio";
test.describe.configure({ mode: "default", timeout: 180000 });
for (const width of [320, 390, 1280]) {
  test("local studio workflows at " + width, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/tools");
    const app = page.locator(".alo-studio");
    const button = (name: string) => app.getByRole("button", { name, exact: true });
    const open = async (tool: Tool) => {
      await page.locator(`[data-tool="${tool}"]`).click({ timeout: 60000 });
      await expect(app.getByRole("heading", { level: 1 })).toHaveText(studios[tool][0]);
      await expect
        .poll(() => app.evaluate((e) => e.scrollWidth - e.clientWidth))
        .toBeLessThanOrEqual(1);
    };
    const back = async () => {
      await expect
        .poll(() => app.evaluate((e) => e.scrollWidth - e.clientWidth))
        .toBeLessThanOrEqual(1);
      await button("Zurück zu den Werkzeugen").click();
      await expect(page.getByRole("heading", { level: 1, name: "Werkzeuge" })).toBeVisible();
    };
    await open("check");
    await expect(app.getByText(/Browser meldet/)).toBeVisible();
    await back();
    await open("clip");
    await app.locator("textarea").fill(" Test   A ");
    await button("Leerzeichen bereinigen").click();
    await expect(app.locator("textarea")).toHaveValue("Test A");
    await button("Sofort löschen").click();
    await expect(app.locator("textarea")).toHaveValue("");
    await back();
    await open("score");
    await app.locator("textarea").fill("Ada\nBea");
    await button("Partie starten").click();
    const numbers = app.getByRole("spinbutton");
    await numbers.nth(0).fill("-3");
    await numbers.nth(1).fill("7");
    await button("Runde werten").click();
    await expect(app.locator("article")).toContainText(/Bea\s*7\s*Punkte/);
    await button("Letzte Runde zurücknehmen").click();
    await expect(app.getByText("Runde 1", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Rückgängig" }).click();
    await expect(app.getByText("Runde 2", { exact: true })).toBeVisible();
    await back();
    await open("recipes");
    await app.getByLabel("Rezept", { exact: true }).fill("Reis");
    await app.getByPlaceholder(/200 g Reis/).fill("200 g Reis");
    await button("Rezept speichern").click();
    await app.getByLabel("Gewünschte Portionen", { exact: true }).fill("4");
    await expect(app.getByText("400 g Reis", { exact: true })).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await button("Als Aufgabe übernehmen").click();
    await expect(app.getByText("Einkauf in Aufgaben gespeichert.")).toBeVisible();
    await button("Auf die Einkaufsliste").click();
    await expect(button("Steht auf der Einkaufsliste")).toBeDisabled();
    await back();
    await open("study");
    await button("Lernblock starten").click();
    await app.getByRole("button", { name: /Stopp und speichern/ }).click();
    await expect(app.getByText("Lernzeit gespeichert.")).toBeVisible();
    await back();
    await open("board");
    await app.getByLabel("Titel", { exact: true }).fill("Gedanken");
    await app.locator("canvas").tap();
    await expect(button("Letzten Strich zurücknehmen")).toBeEnabled();
    await button("Speichern").click();
    await expect(app.getByText("Gedanken", { exact: true })).toBeVisible();
    // The saved row shows a moment before the form has closed; a click in between would only close it.
    await expect(button("Letzten Strich zurücknehmen")).toBeHidden();
    await app.getByText("Neue Skizze", { exact: true }).click();
    await expect(button("Letzten Strich zurücknehmen")).toBeDisabled();
    await app.locator("canvas").tap();
    await expect(button("Letzten Strich zurücknehmen")).toBeEnabled();
    page.once("dialog", (dialog) => dialog.accept());
    await button("Bearbeiten").click();
    await expect(button("Letzten Strich zurücknehmen")).toBeDisabled();
    await back();
    await open("prompts");
    // By role: the text inside a filled field counts as part of its label for `getByLabel`.
    const promptTitle = app.getByRole("textbox", { name: "Titel", exact: true });
    const promptText = app.getByRole("textbox", { name: "Prompt", exact: true });
    await promptTitle.fill("Alter Entwurf");
    await promptText.fill("Alte Eingabe");
    await button("Verwerfen").click();
    await page.getByRole("button", { name: "Rückgängig", exact: true }).click();
    await expect(promptTitle).toHaveValue("Alter Entwurf");
    await expect(promptText).toHaveValue("Alte Eingabe");
    // The notice just used is still fading out; only the one for the next draft may be left.
    await expect(page.getByRole("button", { name: "Rückgängig", exact: true })).toHaveCount(0);
    await button("Verwerfen").click();
    await promptTitle.fill("Neuer Entwurf");
    await promptText.fill("Neue Eingabe");
    await page.getByRole("button", { name: "Rückgängig", exact: true }).click();
    await expect(promptTitle).toHaveValue("Neuer Entwurf");
    await expect(promptText).toHaveValue("Neue Eingabe");
    await promptTitle.fill("Mein Prompt");
    await promptText.fill("Bitte kurz.");
    await button("Speichern").click();
    await expect(app.getByText("Mein Prompt")).toBeVisible();
    await back();
    await open("inbox");
    await app.getByLabel("Titel", { exact: true }).fill("Reise");
    await app.getByLabel("Text oder Link", { exact: true }).fill("[ ] Schuhe");
    await button("Speichern").click();
    await button("In die Reisemappe").click();
    await expect(app.getByText("Zur Reisemappe kopiert.")).toBeVisible();
    await back();
    await open("travel");
    await app.getByRole("checkbox", { name: "Schuhe" }).click();
    await expect(app.getByRole("checkbox", { name: "Schuhe" })).toBeChecked();
    await back();
    await open("pdf");
    const pdf = await PDFDocument.create();
    pdf.addPage([200, 400]);
    const bytes = Buffer.from(await pdf.save());
    await app.locator("input").setInputFiles(
      ["a", "b"].map((name) => ({
        name: name + ".pdf",
        mimeType: "application/pdf",
        buffer: bytes,
      })),
    );
    await button("90° drehen").first().click();
    await button("Nach unten").first().click();
    await expect(app.locator("article").last()).toContainText("a.pdf");
    const save = page.waitForEvent("download");
    await button("PDF herunterladen (2)").click();
    expect((await save).suggestedFilename()).toBe("Alo-Dokument.pdf");
    await back();
    await open("qr");
    await app.locator("textarea").fill("https://example.invalid/abc");
    await button("QR-Code erzeugen").click();
    await expect(app.locator("canvas")).toHaveAttribute("width", "512");
    await expect(app.locator("canvas")).toBeVisible();
    const image = {
      name: "code.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        await app
          .locator("canvas")
          .evaluate((c) => (c as HTMLCanvasElement).toDataURL().split(",")[1]),
        "base64",
      ),
    };
    await app.locator("input").setInputFiles(image);
    await expect(app.locator("output")).toContainText("https://example.invalid/abc");
    expect(page.url()).toContain("/tools");
    await back();
    await open("image");
    await app.locator("input[type=file]").setInputFiles(image);
    await app.getByLabel("Ausgabebreite (px)").fill("256");
    await expect(app.locator("canvas")).toHaveAttribute("width", "256");
    await back();
  });
}
