import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;

for (const [width, height, scheme] of [
  [320, 640, "dark"],
  [390, 844, "light"],
  [1280, 800, "dark"],
] as const)
  test(`visitors try Alo before they sign up (${width}px, ${scheme})`, async ({ guest: page }) => {
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height });
    await open(page, "/auth");
    const alo = page.getByRole("region", { name: "Alo ausprobieren" });
    const shot = async (name: string) => {
      expect(await problems(page), name).toEqual([]);
      if (shots)
        await page.screenshot({ path: `${shots}/try-${name}-${width}.png`, fullPage: true });
    };

    const count = alo.getByRole("button", { name: /^Tippe für jeden Liegestütz/ });
    for (let push = 0; push < 9; push++) await count.click();
    await expect(alo.getByRole("status")).toContainText("noch 1 bis 10");
    await count.press("Enter");
    await expect(alo.getByRole("status")).toContainText("10 Liegestütze");
    await shot("move");

    await alo.getByRole("button", { name: "Essen", exact: true }).click();
    await alo.getByRole("button", { name: "2 Brötchen mit Käse" }).click();
    await expect(alo.getByRole("list", { name: "Erkannt" }).getByRole("listitem")).toHaveCount(2);
    await shot("food");
    await alo.getByLabel("Was gab es heute?").fill("Zauberkuchen");
    await expect(alo.getByText("„Zauberkuchen“ kenne ich noch nicht.")).toBeVisible();

    await alo.getByRole("button", { name: "Begleiter", exact: true }).click();
    await alo.getByRole("button", { name: "Koa" }).click();
    await expect(alo.getByRole("status")).toContainText("Koa");
    await shot("pet");

    // Trying things out leaves nothing behind on the device.
    const kept = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    expect(kept).not.toMatch(/Zauberkuchen|food-log|koa/);

    await alo.getByRole("button", { name: "Mit Konto loslegen" }).click();
    await expect(page.getByRole("heading", { name: "Konto erstellen" })).toBeInViewport();
    await expect(page.getByLabel("Anzeigename")).toBeVisible();
    if (width < 850) {
      await page.getByRole("button", { name: "Zur Anmeldung" }).click();
      await expect(page.getByRole("heading", { name: "Willkommen zurück" })).toBeInViewport();
    }
  });
