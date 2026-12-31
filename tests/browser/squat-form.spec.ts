import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
  [1280, "dark"],
] as const)
  test(`squats offer the camera and say first what it needs (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    const outside: string[] = [];
    page.on("request", (request) => {
      if (/jsdelivr|storage\.googleapis/.test(request.url())) outside.push(request.url());
    });
    await open(page, "/workout/squat");
    await page.getByRole("button", { name: "Mit Kamera zählen und Form prüfen" }).click();
    await expect(page).toHaveURL(/mode=camera/);
    await expect(page.getByText(/Schulter, Hüfte, Knie und Knöchel/)).toBeVisible();
    await expect(page.getByText(/Hosentasche/)).toHaveCount(0);
    expect(await problems(page)).toEqual([]);
    if (process.env.ALO_SHOTS)
      await page.screenshot({ path: `${process.env.ALO_SHOTS}/squat-${width}.png` });
    // Nothing is loaded and no camera asked for before "Starten".
    expect(outside).toEqual([]);
    await page.getByRole("button", { name: "Ohne Kamera eintragen" }).click();
    await expect(page).toHaveURL(/mode=manual/);
  });
