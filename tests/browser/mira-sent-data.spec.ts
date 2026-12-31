import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const NAME = "Daten, die beim Senden mitgehen";

test("what goes along with a question is told in Mira's settings, not in the chat", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await open(page, "/ai");
  await expect(page.locator("textarea").first()).toBeVisible();
  await expect(page.getByText(NAME)).toHaveCount(0);

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/settings/apps/mira");
    await page.locator(".settings-fold", { hasText: NAME }).click();
    const told = page.getByRole("region", { name: NAME });
    // Nothing is shared until someone allows it.
    await expect(told.getByRole("status")).toHaveText(
      "Aus. Mira erhält nur deine Frage und den Verlauf des Chats.",
    );
    expect(await problems(page)).toEqual([]);
  }
});
