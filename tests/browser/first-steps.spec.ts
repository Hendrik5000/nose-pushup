import { open, problems } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

const shots = process.env.ALO_SHOTS;

test("the first start asks for a look, shows three places and opens the first app", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seen")) return;
    sessionStorage.setItem("seen", "1");
    for (const key of Object.keys(localStorage))
      if (key.startsWith("nose-push:tour-seen")) localStorage.removeItem(key);
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/ai");
  const welcome = page.getByRole("dialog", { name: "So sieht dein Alo aus" });
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: "Hell" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "light");
  if (shots) await page.screenshot({ path: `${shots}first1.png` });
  await welcome.getByRole("button", { name: "Dunkel" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("heading", { name: "Hier findest du alles" })).toBeFocused();
  if (shots) await page.screenshot({ path: `${shots}first2.png` });
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("button", { name: "Rundgang machen" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}first3.png` });
  await page.getByRole("button", { name: "Trainieren" }).click();
  await expect(page).toHaveURL(/\/training/);
  await open(page, "/ai");
  await expect(page.getByRole("textbox", { name: "Deine Frage an Mira" })).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
});
