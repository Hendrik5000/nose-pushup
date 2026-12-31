import { open } from "./checks";
import { expect, test } from "./fixtures";

test("account settings expose a dedicated conflict review without displaying secrets", async ({
  member: page,
}) => {
  await open(page, "/settings/profile");
  await page.getByRole("button", { name: /Kontoeinstellungen abgleichen/ }).click();
  const dialog = page.getByRole("dialog", { name: "Kontoeinstellungen abgleichen" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Keine bekannten Konflikte in diesen Kontoeinstellungen."),
  ).toBeVisible();
  await expect(dialog.getByText(/API-Schlüssel werden hier nicht angezeigt/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Dieses Gerät behalten" })).toHaveCount(0);
});
