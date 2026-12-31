import { open } from "./checks";
import { expect, test } from "./fixtures";
import { answerWork } from "./mira-work";

test("Agent prefers the account's stored Gemini over shared OpenRouter and never silently switches", async ({
  member: page,
}) => {
  const owner = "00000000-0000-4000-8000-000000000001";
  const work = await answerWork(page, [{ text: "Testantwort" }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/mira-agent");
  await expect(page.getByRole("heading", { name: "Was soll ich erledigen?" })).toBeVisible();
  await page.evaluate(async (id) => {
    const memoryPath = "/src/lib/ai-provider-memory.ts";
    const preferencePath = "/src/lib/account-preferences-sync.ts";
    const { setProviderVaultStatus } = (await import(
      memoryPath
    )) as typeof import("../../src/lib/ai-provider-memory");
    const { saveAccountPreference } = (await import(
      preferencePath
    )) as typeof import("../../src/lib/account-preferences-sync");
    setProviderVaultStatus(id, {
      available: true,
      providers: [{ provider: "google", enabled: true, updatedAt: new Date().toISOString() }],
      shared: { available: true, remaining: 50, limit: 50 },
    });
    saveAccountPreference(id, "mira-model", "gemini-3.1-flash-lite");
  }, owner);
  await expect(page.locator(".alo-mira-sketch-provider")).toContainText("Gemini 3.1 Flash-Lite");
  await page.getByLabel("Dein Auftrag").fill("Testauftrag");
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  await expect(page.getByRole("region", { name: /starten\?$/ })).toContainText("Google-Schlüssel");
  expect(work.requests).toHaveLength(0);
  // If the saved Gemini credential is disabled while approval is pending, no other provider can run.
  await page.evaluate(async (id) => {
    const path = "/src/lib/ai-provider-memory.ts";
    const { setProviderVaultStatus } = (await import(
      path
    )) as typeof import("../../src/lib/ai-provider-memory");
    setProviderVaultStatus(id, {
      available: true,
      providers: [{ provider: "google", enabled: false, updatedAt: new Date().toISOString() }],
      shared: { available: true, remaining: 50, limit: 50 },
    });
  }, owner);
  await expect(page.locator(".alo-mira-sketch-provider")).toContainText("Gemini nicht verfügbar");
  await expect(page.getByRole("region", { name: /starten\?$/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Auftrag starten" })).toBeDisabled();
  expect(work.requests).toHaveLength(0);
  // Freely choosing OpenRouter in the account remains supported.
  await page.evaluate(async (id) => {
    const path = "/src/lib/account-preferences-sync.ts";
    const { saveAccountPreference } = (await import(
      path
    )) as typeof import("../../src/lib/account-preferences-sync");
    saveAccountPreference(id, "mira-model", "openrouter/free");
  }, owner);
  await expect(page.locator(".alo-mira-sketch-provider")).toContainText("OpenRouter Free");
  expect(work.requests).toHaveLength(0);
});
