import { expect, test } from "./fixtures";
import { open, problems } from "./checks";

test("the next mission is ticked off on the start page and can be taken back", async ({
  member: page,
}) => {
  await open(page, "/gta6");
  const hero = page.getByRole("region", { name: "Deine nächste Mission" });
  const mission = hero.getByRole("heading");
  const first = await mission.innerText();
  await hero.getByRole("button", { name: "Geschafft" }).click();
  await expect(mission).not.toHaveText(first);
  await expect(page.getByRole("img", { name: /1 von 92 Missionen/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("img", { name: /1 von 92 Missionen/ })).toBeVisible();
  const second = await mission.innerText();
  await hero.getByRole("button", { name: "Geschafft" }).click();
  await expect(mission).not.toHaveText(second);
  await hero.getByRole("button", { name: /Rückgängig/ }).click();
  await expect(mission).toHaveText(second);
});

test("someone in the middle of the game sets the position in a few taps", async ({
  member: page,
}) => {
  await open(page, "/gta6#missions");
  await page.getByRole("button", { name: "Kapitel 3" }).click();
  await page.getByRole("button", { name: "Eine Mission weiter" }).click();
  await page.getByRole("button", { name: "Hier bin ich" }).click();
  await expect(page.getByRole("status").getByText("34 von 92")).toBeVisible();
  // Names of later missions stay covered until someone asks for them.
  const covered = page.getByRole("button", { name: /verdeckte Missionen/ }).first();
  await expect(covered).toBeVisible();
  await page.getByRole("switch", { name: "Kommende Namen zeigen" }).click();
  await expect(covered).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByRole("img", { name: /0 von 92 Missionen/ })).toBeVisible();
});

test("counters, vehicles and trophies work together", async ({ member: page }) => {
  await open(page, "/gta6#collections");
  await page.getByRole("button", { name: "Entdecken" }).click();
  const vehicles = page.getByRole("textbox", { name: /Fahrzeuge gescannt/ });
  await vehicles.fill("199");
  await vehicles.press("Enter");
  await page.getByRole("button", { name: "Fahrzeuge gescannt: mehr" }).click();
  await expect(vehicles).toHaveValue("200");
  await page.getByRole("link", { name: "Garage" }).click();
  await page.getByRole("button", { name: "Fahrzeugliste" }).click();
  await page.getByRole("searchbox", { name: "Fahrzeugliste durchsuchen" }).fill("banshee");
  const banshee = page.getByRole("button", { name: "Bravado Banshee" });
  await banshee.click();
  await expect(banshee).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("200 von 200")).toBeVisible();

  await page.getByRole("button", { name: "Meine Garage" }).click();
  await page.getByRole("textbox", { name: "Fahrzeugname" }).fill("banshee");
  await page.getByRole("button", { name: "Bravado Banshee" }).click();
  await expect(page.getByRole("combobox", { name: "Klasse" })).toHaveValue("Sportwagen");
});

test("the map opens the place behind an area", async ({ member: page }) => {
  await open(page, "/gta6#map");
  const area = page.getByRole("button", { name: "Port Gellhorn", exact: true });
  await area.click();
  await expect(area).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/#map\?place=Port%20Gellhorn/);
  await expect(page.getByText(/Günstige Motels/)).toBeVisible();
  await area.click();
  await expect(area).toHaveAttribute("aria-pressed", "false");
});

const parts = ["home", "missions", "collections", "trophies", "garage", "map", "news"];

test("text at twice the size fits in every area of the hub", async ({ member: page }) => {
  for (const part of parts) {
    await open(page, `/gta6${part === "home" ? "" : `#${part}`}`);
    await expect(page.locator(`main[data-section="${part}"] h2`).first()).toBeAttached();
    await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    // Measuring before the larger text is drawn would find nothing wrong.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, part).toBeLessThanOrEqual(0);
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  }
});

for (const look of ["light", "dark"] as const)
  for (const width of [320, 390, 1280])
    test(`every area of the hub fits and is accessible (${look}, ${width} px)`, async ({
      member: page,
    }) => {
      test.slow();
      await page.emulateMedia({ colorScheme: look, reducedMotion: "reduce" });
      await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), look);
      await page.setViewportSize({ width, height: 844 });
      for (const part of parts) {
        await open(page, `/gta6${part === "home" ? "" : `#${part}`}`, async () => {
          await expect(page.locator(`main[data-section="${part}"] h2`).first()).toBeAttached();
        });
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(over, part).toBeLessThanOrEqual(0);
        expect(await problems(page), part).toEqual([]);
      }
    });
