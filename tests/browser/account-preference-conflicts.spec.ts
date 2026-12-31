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
  await expect(dialog.getByText("Cloud-Verbindung noch nicht geprüft.")).toBeVisible();
  await dialog.getByRole("button", { name: "Jetzt abgleichen" }).click();
  await expect(
    dialog.getByText("Der Kontenabgleich ist in dieser Sitzung nicht aktiv."),
  ).toBeVisible();
});

test("account settings retry a failed cloud read without claiming that empty groups are saved", async ({
  member: page,
}) => {
  // The shared browser suite intentionally uses the legacy Lovable backend, which
  // disables account preferences. Enable only the production sync branch in this
  // test while retaining the isolated backend URL and synthetic credentials.
  await page.route("**/supabase/publicBackendConfig.ts*", async (route) => {
    expect(new URL(route.request().url()).hostname).toBe("127.0.0.1");
    const response = await route.fetch();
    const original = await response.text();
    const body = original.replace(
      /backend:\s*vite\?\.VITE_ALO_AUTH_BACKEND/,
      'backend: "supabase"',
    );
    expect(body).not.toBe(original);
    expect(body).toContain("https://alo-browser-test.invalid");
    await route.fulfill({ response, body });
  });
  let readFails = true;
  let reads = 0;
  let writes = 0;
  await page.route("https://alo-browser-test.invalid/rest/v1/alo_account_preferences*", (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    expect(route.request().method()).toBe("GET");
    reads += 1;
    return route.fulfill({
      status: readFails ? 503 : 200,
      json: readFails ? { message: "Synthetic read failure" } : [],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
      },
    });
  });
  await page.route(
    "https://alo-browser-test.invalid/rest/v1/rpc/alo_save_account_preference",
    (route) => {
      if (route.request().method() !== "OPTIONS") writes += 1;
      return route.fallback();
    },
  );
  await open(page, "/settings/profile");
  await page.getByRole("button", { name: /Kontoeinstellungen abgleichen/ }).click();
  const dialog = page.getByRole("dialog", { name: "Kontoeinstellungen abgleichen" });
  await dialog.getByText("Cloud-Abgleich: 0 von 21 zuletzt bestätigt", { exact: true }).click();
  await expect(
    dialog.getByText(
      "Cloud-Daten konnten nicht abgerufen werden. Lokale Änderungen bleiben erhalten.",
    ),
  ).toBeVisible();
  expect(reads).toBeGreaterThan(0);
  readFails = false;
  const refreshed = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).hostname === "alo-browser-test.invalid" &&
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
  const status = dialog.locator('dl[aria-label="Cloud-Status der Einstellungen"]');
  await expect(status.getByText("Nicht bestätigt", { exact: true })).toHaveCount(21);
  expect(writes).toBe(0);
});
