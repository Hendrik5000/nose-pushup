import { ALO_TOOLS, type AloToolId } from "../../src/lib/alo-tools";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const ids = Object.keys(ALO_TOOLS) as AloToolId[];
const parts = (["light", "dark"] as const).flatMap((scheme) =>
  [0, 1, 2].map((part) => [scheme, part] as const),
);

for (const [scheme, part] of parts)
  test(`tools open, fit a small phone and can be read, ${scheme} ${part + 1}`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, "/tools", async () => {
      for (const id of ids.filter((_, index) => index % 3 === part)) {
        await page.locator(`main button[data-tool="${id}"]`).click();
        const tool = page.getByRole("dialog", { name: ALO_TOOLS[id].name });
        await expect(tool.locator(".alo-tool-body > :not([aria-busy])").first()).toBeVisible();
        expect(await problems(page), id).toEqual([]);
        const body = tool.locator(".alo-tool-body");
        expect(await body.evaluate((box) => box.scrollWidth - box.clientWidth), id).toBeLessThan(2);
        if (process.env.SHOTS)
          await page.screenshot({ path: `${process.env.SHOTS}/tool-${scheme}-${id}.png` });
        await page.keyboard.press("Escape");
        await expect(tool).toBeHidden();
      }
    });
  });

test("a shopping list sorts itself, and what is gone comes back", async ({ member: page }) => {
  await page.goto("/tools?tool=shopping");
  const list = page.getByRole("dialog", { name: "Einkaufsliste" });
  const field = list.getByRole("textbox", { name: "Was fehlt?" });
  await field.fill("Milch, Äpfel und Brot");
  await field.press("Enter");
  await expect(list.getByRole("heading", { level: 3 })).toHaveText([
    "Obst & Gemüse",
    "Brot & Gebäck",
    "Kühlregal",
  ]);
  await list.getByRole("checkbox", { name: "Milch" }).click();
  await expect(list.getByRole("checkbox", { name: "Milch" })).toBeChecked();
  await list.getByRole("button", { name: "Brot löschen" }).click();
  await expect(list.getByRole("checkbox", { name: "Brot" })).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(list.getByRole("checkbox", { name: "Brot" })).toBeVisible();
  await page.goto("/tools?tool=shopping");
  await expect(list.getByRole("checkbox")).toHaveCount(3);
});

test("grades tell what the next one has to be", async ({ member: page }) => {
  await page.goto("/tools?tool=grades");
  const tool = page.getByRole("dialog", { name: "Noten" });
  await tool.getByLabel("Fach").fill("Mathe");
  await tool.getByLabel("Note", { exact: true }).fill("3");
  await tool.getByRole("button", { name: "Note eintragen" }).click();
  await tool.getByRole("button", { name: /Mathe/ }).click();
  await tool.getByLabel("Gewünschter Durchschnitt").fill("2,5");
  await expect(tool.getByText("Du brauchst eine 2 oder besser.")).toBeVisible();
});
