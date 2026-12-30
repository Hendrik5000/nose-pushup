import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const shots = process.env.ALO_SHOTS;
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const link = "https://example.org/rezept";
const shared = JSON.stringify({ title: "Kürbissuppe", text: `Für Samstag\n${link}`, cut: false });

test("a link from another app goes to Mira, a task or a chat", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/shared");
  await expect(page.getByText(/Tippe dort auf „Teilen“ und wähle Alo/)).toBeVisible();
  await expect(page.locator(".app-homebar")).toHaveCount(0);
  await expect(page.locator(".alo-shell-dock")).toBeVisible();
  await expect(page.getByRole("button", { name: "Weiter" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Schon kopiert? Hier einfügen" }).fill(link);
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByText("example.org", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mit Mira besprechen" })).toBeVisible();
  const share = async () => {
    await page.evaluate((value) => sessionStorage.setItem("alo-shared-in", value), shared);
    await open(page, "/shared");
    await expect(page.getByText("Für Samstag")).toBeVisible();
  };

  await share();
  const room = page.getByRole("button", { name: /Frühsport/ });
  await expect(room).toBeVisible();
  if (shots) await page.waitForTimeout(700);
  if (shots) await page.screenshot({ path: `${shots}shared.png` });
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await room.click();
  await expect(page).toHaveURL(/\/chat/);
  await expect(page.getByRole("textbox", { name: /Nachricht/ })).toHaveValue(
    `Kürbissuppe\nFür Samstag\n${link}`,
  );

  await share();
  await page.getByRole("button", { name: "Als Aufgabe merken" }).click();
  await expect(page.getByText("Als Aufgabe gespeichert.")).toBeVisible();
  const titles = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith("alo-workspace"))
        .flatMap((key) => JSON.parse(localStorage.getItem(key)!))
        .filter((row) => row.kind === "task" && !row.deleted)
        .map((row) => row.body.title),
    );
  expect(await titles()).toContain(`Kürbissuppe ${link}`);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect.poll(titles).not.toContain(`Kürbissuppe ${link}`);

  await share();
  await page.getByRole("button", { name: "Mit Mira besprechen" }).click();
  await expect(page).toHaveURL(/\/ai/);
  await expect(page.getByRole("textbox").first()).toHaveValue(`Kürbissuppe\nFür Samstag\n${link}`);
  expect(await problems(page)).toEqual([]);
});
