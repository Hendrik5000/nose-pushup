import { expect, test } from "./fixtures";

test("Mira Live loads the optional local model only on request and keeps the system voice on slow devices", async ({
  member: page,
}) => {
  let workerRequests = 0;
  let externalModelRequests = 0;
  await page.route("https://huggingface.co/**", (route) => {
    externalModelRequests += 1;
    return route.abort();
  });
  // Simulate the worker speed assessment, not speech or any external model API.
  await page.route(/\/pocket\.worker[^/]*\.js(?:\?.*)?$/, (route) => {
    workerRequests += 1;
    return route.fulfill({
      contentType: "text/javascript",
      body: `self.onmessage = ({ data }) => {
        if (data.type === "init") self.postMessage({ type: "ready", rtf: 3, firstMs: 5000 });
      };`,
    });
  });
  await page.goto("/ai");
  await expect(page.getByRole("textbox", { name: "Deine Frage an Mira" })).toBeVisible();
  expect(workerRequests).toBe(0);
  await page.getByRole("button", { name: "Sprachgespräch mit Mira starten" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("Systemstimme · KI-Stimme optional", { exact: true }).click();
  await expect(dialog.getByRole("button", { name: "KI-Stimme laden", exact: true })).toBeVisible();
  expect(workerRequests).toBe(0);
  await dialog.getByRole("button", { name: "KI-Stimme laden", exact: true }).click();
  await expect(
    dialog.getByText("Systemstimme aktiv · KI zu langsam", { exact: true }),
  ).toBeVisible();
  expect(workerRequests).toBe(1);
  expect(externalModelRequests).toBe(0);
  await dialog.getByRole("button", { name: "Systemstimme verwenden" }).click();
  await expect(
    dialog.getByText("Systemstimme · KI-Stimme optional", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Zum Mira-Chat zurückkehren" }).click();
  await expect(dialog).toHaveCount(0);
});
