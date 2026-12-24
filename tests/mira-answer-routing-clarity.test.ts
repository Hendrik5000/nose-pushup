import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  DEFAULT_PROVIDERS,
  describeProviderSelection,
  selectProvider,
} from "../src/lib/ai-providers.ts";

test("Google initial list fallback describes the known provider and requested model before sending", () => {
  const providers = structuredClone(DEFAULT_PROVIDERS);
  const google = providers.find((p) => p.id === "google")!;
  google.enabled = true;
  google.apiKey = "fixture";
  google.tasks = ["general"];
  const selection = selectProvider(providers, "quick_log");
  assert.equal(selection.reason, "first_enabled_fallback");
  assert.match(
    describeProviderSelection(selection, "quick_log"),
    /vor der Anfrage Google Gemini \(gemini-3.1-flash-lite\)/,
  );
});

test("explicit Free-Router selection and blocked providers cannot silently fall back to another provider", () => {
  const providers = structuredClone(DEFAULT_PROVIDERS);
  for (const provider of providers) {
    if (provider.id === "openrouter") continue;
    provider.enabled = true;
    provider.apiKey = "fixture";
  }
  assert.equal(
    selectProvider(providers, "general", { requestedModel: "openrouter/free" }).provider,
    null,
  );
  providers.find((p) => p.id === "google")!.enabled = false;
  assert.equal(selectProvider(providers, "general").provider, null);
});

test("answer diagnostics distinguish a stored initial choice and unknown actual model from a confirmed switch", () => {
  const component = readFileSync(
    new URL("../src/components/mira/MiraAnswerActions.tsx", import.meta.url),
    "utf8",
  );
  assert.match(component, /Wahl vor der Anfrage, keinen nachträglichen\s+Modellwechsel/);
  assert.match(component, /meta\.provider === "openrouter" && meta\.model === "openrouter\/free"/);
  assert.match(component, /konkrete Antwortmodell wurde nicht bestätigt/);
  assert.match(component, /Modellversion beim Anbieter wurde nicht geprüft/);
});
