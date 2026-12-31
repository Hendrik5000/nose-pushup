import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("equipped character cosmetics survive reload and can be removed from profile design", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/profile");
  await page.getByRole("button", { name: "Charakter", exact: true }).click();
  const character = page.getByRole("dialog", { name: "Dein Charakter" });
  await character.getByRole("button", { name: "Rahmen Stärke", exact: true }).click();
  await character.getByRole("button", { name: "Stärke in Bronze", exact: true }).click();
  await page.keyboard.press("Escape");
  const hero = page.locator(".alo-profile-hero");
  await expect(hero.locator("[data-life-frame='frame-strength']")).toBeVisible();
  await expect(hero.getByText("Stärke in Bronze")).toBeVisible();
  await page.reload();
  await expect(hero.locator("[data-life-frame='frame-strength']")).toBeVisible();
  await hero.getByText("Profil gestalten", { exact: true }).click();
  await hero.getByRole("button", { name: "Charakterabzeichen ablegen" }).click();
  await expect(hero.getByText("Stärke in Bronze")).toHaveCount(0);
  await hero.getByRole("button", { name: "Charakterrahmen ablegen" }).click();
  await expect(hero.locator("[data-life-frame='frame-strength']")).toHaveCount(0);
});
