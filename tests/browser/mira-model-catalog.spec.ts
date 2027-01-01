import { fromJSON, type SerovalJSON } from "seroval";
import { open } from "./checks";
import { expect, test } from "./fixtures";
import type { MiraCatalogRequest } from "../../src/lib/mira-model-catalog";

test("Mira model discovery is explicit, clears one-time keys and discards results after owner change", async ({
  member: page,
}) => {
  const calls: MiraCatalogRequest[] = [];
  let release = () => {};
  const gate: { wait?: Promise<void> } = {};
  const key = "SYNTHETIC_CATALOG_ONLY_KEY";
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    let data: MiraCatalogRequest | undefined;
    try {
      if (body)
        data = (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: MiraCatalogRequest }).data;
    } catch {
      /* Non-catalog requests use the regular synthetic fixture. */
    }
    if (!data?.credential || data.provider !== "anthropic") return route.fallback();
    calls.push(data);
    await gate.wait;
    await route.fulfill({
      json: {
        result: {
          status: "ok",
          models: [
            {
              id: "synthetic-claude",
              name: "Synthetic Claude",
              capabilities: [],
              price: "unknown",
            },
          ],
          truncated: false,
        },
        context: {},
      },
    });
  });
  await open(page, "/settings/apps/mira");
  await page
    .locator(".settings-fold")
    .filter({ has: page.getByText("KI-Anbieter", { exact: true }) })
    .click();
  const catalog = page.getByRole("region", { name: "Aktueller Modellkatalog" });
  await expect(catalog).toBeVisible();
  await catalog.getByLabel("Anbieter für Modellabfrage").selectOption("anthropic");
  await expect(catalog).toContainText(
    "ChatGPT Plus und Claude Pro schließen keine API-Nutzung ein.",
  );
  const paidApproval = catalog.getByRole("button", {
    name: "Kostenfreigabe derzeit nicht verfügbar",
  });
  await expect(paidApproval).toBeDisabled();
  const input = catalog.getByLabel("Einmaliger Katalog-API-Schlüssel");
  const button = catalog.getByRole("button", { name: "Modelle aktuell abrufen" });
  await expect(button).toBeDisabled();
  await input.fill(key);
  expect(calls).toHaveLength(0);
  await button.click();
  await expect(input).toHaveValue("");
  await expect(catalog.getByText("Synthetic Claude", { exact: true })).toBeVisible();
  await expect(catalog).toContainText("nicht für Mira-Antworten freigegeben");
  await expect(catalog).toContainText("Kosten und Kontingent unbekannt");
  await expect(paidApproval).toBeDisabled();
  expect(calls).toHaveLength(1);
  expect(calls[0]?.credential).toEqual({ source: "once", key });
  await input.fill(key);
  gate.wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await button.click();
  await expect.poll(() => calls.length).toBe(2);
  // Invalidating the owner lease simulates an account/session transition without touching a real account.
  await page.evaluate(async () => {
    const path = "/src/lib/alo-store.ts";
    const store = (await import(path)) as typeof import("../../src/lib/alo-store");
    store.setAloOwner("00000000-0000-4000-8000-000000000002");
  });
  release();
  await expect(catalog.getByText("Synthetic Claude", { exact: true })).toHaveCount(0);
  await expect(catalog.getByLabel("Einmaliger Katalog-API-Schlüssel")).toHaveCount(0);
});
