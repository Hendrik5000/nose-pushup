import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

/** Headless browsers never grant notifications, so the permission is played here. */
const allow = () => {
  const shown: string[] = [];
  class Played extends EventTarget {
    static permission = "granted";
    static requestPermission = async () => "granted";
    constructor(title: string) {
      super();
      shown.push(title);
    }
    close() {}
  }
  Object.assign(window, { Notification: Played, shown });
  ServiceWorkerRegistration.prototype.showNotification = async (title: string) => {
    shown.push(title);
  };
};

test("a reminder is switched on and its time turned", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await page.addInitScript(allow);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/settings/notifications");
    await expect(page.getByRole("status").filter({ hasText: "Erlaubt" })).toBeVisible();
    const reminder = page.getByRole("button", { name: /^Tägliche Erinnerung/ });
    if ((await reminder.getAttribute("aria-pressed")) === "false") await reminder.click();
    await expect(reminder).toHaveAttribute("aria-pressed", "true");
    await page.locator("summary", { hasText: "Zum Ändern antippen" }).click();
    const hour = page.getByRole("spinbutton", { name: "Stunde" });
    await hour.focus();
    const before = Number(await hour.getAttribute("aria-valuenow"));
    await page.keyboard.press("ArrowDown");
    const time = `Um ${String((before + 23) % 24).padStart(2, "0")}:`;
    await expect(page.getByText(time)).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await page.reload();
    await expect(page.getByText(time)).toBeVisible();
  }
});

test("a test notification appears only on a click", async ({ member: page }) => {
  await page.addInitScript(allow);
  await open(page, "/settings/notifications");
  const shown = () => page.evaluate(() => (window as unknown as { shown: string[] }).shown);
  const button = page.getByRole("button", { name: "Probe zeigen" });
  await expect(button).toBeVisible();
  expect(await shown()).toEqual([]);
  await button.click();
  await expect.poll(shown).toEqual(["So meldet sich Alo"]);
});
