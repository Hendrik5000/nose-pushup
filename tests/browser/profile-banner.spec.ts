import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** A tall picture: red above, blue below, so the visible part can be told apart. */
async function picture(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 1600;
    const paint = canvas.getContext("2d")!;
    paint.fillStyle = "#b91c1c";
    paint.fillRect(0, 0, 800, 800);
    paint.fillStyle = "#1d4ed8";
    paint.fillRect(0, 800, 800, 800);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "urlaub.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}
/** The profile of a filled account, without the invitation that would lie above it. */
async function openProfile(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  await open(page, "/profile");
}
const banner = (page: Page) => page.locator(".alo-profile-top > .alo-profile-banner");

for (const [scheme, width] of [
  ["light", 320],
  ["dark", 390],
  ["dark", 1280],
] as const)
  test(`the profile banner can be a picture of one's own (${scheme}, ${width})`, async ({
    member: page,
  }) => {
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height: 844 });
    await openProfile(page);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Eigenes Bild als Banner wählen" }).click();
    await (await chooser).setFiles(await picture(page));

    await expect(banner(page)).toHaveAttribute("data-banner", "own");
    await expect(banner(page)).toHaveCSS("background-image", /^url\("data:image\/jpeg/);
    // Choosing opens the settings, so the visible part can be set right away.
    const part = page.getByRole("slider", { name: "Ausschnitt" });
    await part.focus();
    await page.keyboard.press("End");
    await expect(banner(page)).toHaveCSS("background-position", "50% 100%");
    expect(await problems(page)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    if (process.env.ALO_SHOTS)
      await page.screenshot({
        path: `${process.env.ALO_SHOTS}/banner-${scheme}-${width}.png`,
        fullPage: true,
      });

    await page.reload();
    await expect(banner(page)).toHaveAttribute("data-banner", "own");
    await expect(banner(page)).toHaveCSS("background-position", "50% 100%");

    // Another banner keeps the picture, removing it takes it off the device.
    await page.getByText("Profil gestalten").click();
    await page.getByRole("radio", { name: "Lagune" }).check({ force: true });
    await expect(banner(page)).toHaveAttribute("data-banner", "2");
    await page.getByRole("radio", { name: "Eigenes Bild" }).check({ force: true });
    await page.getByRole("button", { name: "Entfernen", exact: true }).click();
    await expect(banner(page)).toHaveAttribute("data-banner", "0");
    await expect(page.getByRole("button", { name: "Eigenes Bild hinzufügen" })).toBeVisible();
    expect(
      await page.evaluate(() => Object.values(localStorage).some((v) => v.startsWith("data:"))),
    ).toBe(false);
  });

test("a file that is no picture leaves the banner as it was", async ({ member: page }) => {
  await openProfile(page);
  await page
    .locator('input[type="file"][aria-label="Bild für den Banner"]')
    .setInputFiles({ name: "kaputt.png", mimeType: "image/png", buffer: Buffer.from("nein") });
  await expect(page.getByRole("alert")).toContainText("Versuche ein anderes Foto");
  await expect(banner(page)).toHaveAttribute("data-banner", "0");
});
