import { open, problems } from "./checks";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { giveVoices } from "./voices";

const voices = [
  { name: "Eddy (Deutsch (Deutschland))" },
  { name: "Microsoft Katja Online (Natural) - German (Germany)", localService: false },
  { name: "Anna (Premium)" },
  { name: "Samantha", lang: "en-US" },
];

for (const [width, height, scheme] of [
  [320, 568, "dark"],
  [390, 844, "light"],
  [1280, 800, "dark"],
] as const)
  test(`Miras Stimme lässt sich wählen und anhören · ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const device = await giveVoices(page, voices);
    await open(page, "/settings/apps/mira");
    await page.locator(".settings-fold", { hasText: "Miras Stimme" }).click();
    const settings = page.getByRole("region", { name: "Miras Stimme" });
    const voice = settings.getByRole("combobox", { name: "Stimme" });
    await expect(voice.locator("option")).toHaveText([
      "Automatisch · Anna",
      "Anna · natürlich",
      "Eddy",
      "Katja · natürlich · über Internet",
    ]);

    await settings.getByRole("button", { name: "Anhören" }).click();
    await device.reach("Lauf");
    await expect(settings.locator("mark")).toHaveText("Lauf");
    if (process.env.ALO_SHOTS)
      await page.screenshot({ path: `${process.env.ALO_SHOTS}/voice-${width}.png` });
    await settings.getByRole("button", { name: "Stopp" }).click();
    await expect(settings.locator("mark")).toHaveCount(0);

    await voice.selectOption({ label: "Katja · natürlich · über Internet" });
    await expect(settings).toContainText("geht an den Hersteller deines Browsers");
    await settings.getByRole("radio", { name: "Zügig" }).check();
    await settings.getByRole("button", { name: "Anhören" }).click();
    await device.finish();
    await expect(settings.getByRole("button", { name: "Anhören" })).toBeVisible();
    expect(await device.sound()).toEqual([
      { voice: "Anna (Premium)", rate: 0.96 },
      { voice: "Microsoft Katja Online (Natural) - German (Germany)", rate: 1.15 },
    ]);
    expect(await problems(page)).toEqual([]);
  });

test("Die gewählte Stimme liest auch Antworten im Chat vor, Satz für Satz", async ({
  member: page,
}) => {
  await fillMira(
    page,
    async () => "Lauf morgen ca. 30 Min. ganz locker.\n\n- Erst dehnen\n- Dann los",
  );
  const device = await giveVoices(page, voices);
  await open(page, "/settings/apps/mira");
  await page.locator(".settings-fold", { hasText: "Miras Stimme" }).click();
  const settings = page.getByRole("region", { name: "Miras Stimme" });
  await settings.getByRole("combobox", { name: "Stimme" }).selectOption({ label: "Eddy" });
  await settings.getByRole("radio", { name: "Ruhig" }).check();

  await open(page, "/ai");
  await connectMira(page);
  await page
    .getByRole("textbox", { name: /Nachricht|Mira/ })
    .first()
    .fill("Was soll ich tun?");
  await page.getByRole("button", { name: "Nachricht senden" }).click();
  await page
    .getByRole("button", { name: /vorlesen/i })
    .first()
    .click();
  await device.finish();
  await expect(page.getByRole("button", { name: /vorlesen/i }).first()).toBeVisible();
  expect(await device.spoken()).toEqual([
    "Lauf morgen circa 30 Minuten ganz locker.",
    "Erst dehnen.",
    "Dann los.",
  ]);
  expect(new Set((await device.sound()).map(({ voice, rate }) => `${voice} ${rate}`))).toEqual(
    new Set(["Eddy (Deutsch (Deutschland)) 0.85"]),
  );
});
