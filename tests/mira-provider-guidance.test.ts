import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_PROVIDERS,
  describeMissingProvider,
  selectProvider,
} from "../src/lib/ai-providers.ts";

test("missing and inactive selected providers show the correct setting without secret or silent fallback", () => {
  const empty = structuredClone(DEFAULT_PROVIDERS);
  assert.match(describeMissingProvider(empty, "auto"), /Kein aktiver KI-Anbieter/);
  assert.match(
    describeMissingProvider(empty, "gemini-4-hydrogen"),
    /Google Gemini: API-Schlüssel fehlt/,
  );
  assert.match(
    describeMissingProvider(empty, "openrouter/free"),
    /OpenRouter Free: API-Schlüssel fehlt/,
  );
  const inactive = empty.map((p) => (p.id === "google" ? { ...p, apiKey: "SYNTHETIC_SECRET" } : p));
  assert.match(
    describeMissingProvider(inactive, "auto"),
    /hinterlegt, aber kein Anbieter ist aktiv/,
  );
  assert.match(
    describeMissingProvider(inactive, "gemini-3.1-flash-lite"),
    /Google Gemini: Schlüssel hinterlegt, Anbieter inaktiv/,
  );
  assert.doesNotMatch(describeMissingProvider(inactive, "gemini-4-hydrogen"), /SYNTHETIC_SECRET/);
  const router = inactive.map((p) =>
    p.id === "openrouter" ? { ...p, apiKey: "OTHER_KEY", enabled: true } : p,
  );
  assert.equal(
    selectProvider(router, "general", { requestedModel: "gemini-4-hydrogen" }).provider,
    null,
  );
  assert.equal(
    selectProvider(router, "general", { requestedModel: "auto" }).provider?.id,
    "openrouter",
  );
  assert.doesNotMatch(
    describeMissingProvider(router, "SYNTHETIC_INVALID_MODEL"),
    /SYNTHETIC_INVALID_MODEL/,
  );
});

test("Mira send failure opens settings using the same snapshot and renders current guidance", () => {
  const page = readFileSync(
    new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
    "utf8",
  );
  const controls = readFileSync(
    new URL("../src/components/mira/MiraAppSettingsControls.tsx", import.meta.url),
    "utf8",
  );
  const screen = readFileSync(
    new URL("../src/components/mira/MiraAiSettingsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    page,
    /const sendProviders = loadProviders\(userId\);\s*const selection = selectProvider\(sendProviders, task, \{\s*requestedModel,\s*requiresGoogle: submittedAttachments\.some\([\s\S]*?\}\);[\s\S]*?setError\(describeMissingProvider\(sendProviders, requestedModel\)\);\s*setSettingsOpen\(true\);\s*return null;/,
  );
  assert.match(
    page,
    /const missingProviderNotice = activeProvider\s*\? null\s*: describeMissingProvider\(configuredProviders, requestedModel\)/,
  );
  assert.match(page, /providerNotice=\{missingProviderNotice\}/);
  assert.match(screen, /providerNotice=\{providerNotice\}/);
  assert.match(controls, /role="status">\s*\{providerNotice\}/);
});
