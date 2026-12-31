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
  await dialog.getByText("Cloud-Abgleich: 0 von 21 zuletzt bestätigt", { exact: true }).click();
  const status = dialog.locator('dl[aria-label="Cloud-Status der Einstellungen"]');
  await expect(status).toBeVisible();
  await expect(status.locator("dt")).toHaveCount(21);
  await expect(status.getByText("Mira-Modell", { exact: true })).toBeVisible();
  await expect(status.getByText("Nicht bestätigt", { exact: true })).toHaveCount(21);
  await expect(
    dialog.getByText("Cloud-Daten abgerufen. Speicherstatus siehe unten."),
  ).toBeVisible();
  const refreshed = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname === "/rest/v1/alo_account_preferences" &&
      response.ok(),
  );
  await dialog.getByRole("button", { name: "Jetzt abgleichen" }).click();
  await refreshed;
  await expect(
    dialog.getByText("Abgleich angefordert. Konflikte bleiben unverändert."),
  ).toBeVisible();
  await expect(
    dialog.getByText("Cloud-Daten abgerufen. Speicherstatus siehe unten."),
  ).toBeVisible();
  await expect(status.getByText("Nicht bestätigt", { exact: true })).toHaveCount(21);
});
