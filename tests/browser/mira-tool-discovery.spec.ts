import { open } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { miraLocalToolExamples } from "../../src/lib/mira-local-tool-examples";

for (const [width, scheme] of [
  [320, "light"],
  [390, "dark"],
] as const) {
  test(`Mira Plus offers actual local tool examples without sending or losing drafts · ${width} ${scheme}`, async ({
    member,
  }) => {
    const requests = await fillMira(member);
    await member.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await member.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await member.setViewportSize({ width, height: 844 });
    await open(member, "/ai");
    const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
    const opener = member.getByLabel("Anhänge und Werkzeuge öffnen");
    const group = member.locator(".mira-attachment-menu");
    const tools = group.getByText("Mira-Werkzeuge", { exact: true });
    const example = group.getByRole("button", { name: "Beispiel Rechner einfügen" });
    await field.fill("");
    async function showTools() {
      await opener.click();
      const details = tools.locator("..");
      if ((await details.getAttribute("open")) === null) {
        await tools.focus();
        await tools.press("Enter");
      }
      await expect(example).toBeVisible();
    }
    await showTools();
    const box = await group.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(await group.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(
      1,
    );
    for (const entry of miraLocalToolExamples()) {
      await expect(
        group.getByRole("button", { name: `Beispiel ${entry.label} einfügen` }),
      ).toBeVisible();
    }
    await expect(
      group.getByText("Andere Fragen können das gewählte KI-Modell verwenden.", { exact: false }),
    ).toBeVisible();
    await expect(example).toBeEnabled();
    await example.click();
    await expect(field).toHaveValue("Berechne 17 * 24");
    await expect(field).toBeFocused();
    expect(requests).toHaveLength(0);

    // Nonempty draft and separately selected files must not be changed by examples.
    await showTools();
    await expect(example).toBeDisabled();
    await expect(group.getByText("Dein Entwurf bleibt erhalten.", { exact: false })).toBeVisible();
    await expect(field).toHaveValue("Berechne 17 * 24");
    await tools.press("Escape");
    await member.getByRole("button", { name: "Nachricht senden" }).click();
    await expect(member.getByText("Ergebnis: 408.", { exact: false }).first()).toBeVisible();
    expect(requests).toHaveLength(0);
    await expect(field).toHaveValue("");

    await member.getByLabel("Dateien vom Gerät auswählen").setInputFiles({
      name: "lokaler-entwurf.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Lokaler Entwurf"),
    });
    await expect(
      member.getByRole("button", { name: "lokaler-entwurf.txt entfernen" }),
    ).toBeVisible();
    await showTools();
    await expect(example).toBeDisabled();
    await tools.press("Escape");
    await expect(field).toHaveValue("");
    await member.getByRole("button", { name: "lokaler-entwurf.txt entfernen" }).click();

    await showTools();
    const all = group.getByRole("button", { name: "Alle Alo-Werkzeuge suchen" });
    await all.click();
    await expect(field).toHaveValue("/werkzeug ");
    await expect(field).toBeFocused();
    const list = member.getByRole("listbox", { name: "Was Mira kann" });
    await expect(list.getByRole("option", { name: /^Maximalkraft/ })).toBeVisible();
    expect(requests).toHaveLength(0);
    await field.fill("");
  });
}
