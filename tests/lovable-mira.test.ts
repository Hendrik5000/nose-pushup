import assert from "node:assert/strict";
import test from "node:test";
import type { ChatEvent } from "@lovable.dev/ai-gateway";
import {
  DEFAULT_PROVIDERS,
  isProviderReady,
  saveProviders,
  loadProviders,
  selectProvider,
  toPayload,
} from "../src/lib/ai-providers.ts";
import { clearProviderMemory } from "../src/lib/ai-provider-memory.ts";
import { MIRA_GATEWAY_MODEL } from "../src/lib/lovable-mira.ts";
import {
  buildLovableMiraMessages,
  collectLovableMiraReply,
  runLovableMiraChat,
} from "../src/lib/lovable-mira.server.ts";
import { assertMiraAttachmentProvider } from "../src/lib/mira-attachments.ts";

test("Gateway requires explicit activation, not a client key, and remains opt-in", () => {
  const defaults = DEFAULT_PROVIDERS.find((provider) => provider.id === "lovable");
  assert.ok(defaults);
  assert.equal(isProviderReady(defaults), false);
  const gateway = { ...defaults, enabled: true };
  assert.equal(isProviderReady(gateway), true);
  assert.equal(
    selectProvider([gateway], "general", { requestedModel: MIRA_GATEWAY_MODEL }).provider?.id,
    "lovable",
  );
  assert.equal(toPayload({ ...gateway, apiKey: "discard-this-client-key" }).apiKey, "");
  assert.equal(
    selectProvider([gateway], "vision", {
      requestedModel: MIRA_GATEWAY_MODEL,
      requiresGoogle: true,
    }).provider,
    null,
  );
});

test("Google and OpenRouter selection is unchanged when Gateway is enabled", () => {
  const providers = DEFAULT_PROVIDERS.map((provider) => ({
    ...provider,
    enabled: ["google", "openrouter", "lovable"].includes(provider.id),
    apiKey: provider.id === "lovable" ? "" : "mock-key",
  }));
  assert.equal(selectProvider(providers, "general").provider?.id, "google");
  assert.equal(
    selectProvider(providers, "coding", { requestedModel: "openrouter/free" }).provider?.id,
    "openrouter",
  );
  assert.equal(
    selectProvider(providers, "general", { requestedModel: "gemini-4-hydrogen" }).provider?.id,
    "google",
  );
});

test("Gateway normalization pins its model, discards keys and keeps account separation", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = { length: 0, key: () => null, removeItem: () => {} };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: storage, sessionStorage: storage },
  });
  clearProviderMemory();
  try {
    saveProviders(
      DEFAULT_PROVIDERS.map((provider) =>
        provider.id === "lovable"
          ? { ...provider, enabled: true, apiKey: "discard-key", model: "unapproved" }
          : provider,
      ),
      "gateway-user",
    );
    const saved = loadProviders("gateway-user").find((provider) => provider.id === "lovable");
    assert.equal(saved?.apiKey, "");
    assert.equal(saved?.model, "google/gemini-3-flash-preview");
    assert.equal(saved?.enabled, true);
    assert.equal(
      loadProviders("another-user").find((provider) => provider.id === "lovable")?.enabled,
      false,
    );
  } finally {
    clearProviderMemory();
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("Gateway accepts selected images, rejects PDF, and preserves the system and user messages", () => {
  assert.doesNotThrow(() => assertMiraAttachmentProvider("lovable", [{ mime: "image/png" }]));
  assert.throws(
    () => assertMiraAttachmentProvider("lovable", [{ mime: "application/pdf" }]),
    /PDFs werden nur über Google/,
  );
  const messages = buildLovableMiraMessages("system", [
    {
      role: "user",
      content: "Describe",
      attachments: [
        {
          name: "photo.png",
          mime: "image/png",
          size: 8,
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
      ],
    },
  ]);
  assert.deepEqual(messages, [
    { role: "system", content: "system" },
    {
      role: "user",
      content: [
        { type: "text", text: "Describe" },
        { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } },
      ],
    },
  ]);
});

test("Gateway collects typed streaming text through completion without another request", async () => {
  async function* events(): AsyncIterable<ChatEvent<typeof MIRA_GATEWAY_MODEL>> {
    for (const content of ["Hello", " world"])
      yield {
        object: "chat.completion.chunk",
        id: "mock",
        created: 0,
        model: MIRA_GATEWAY_MODEL,
        choices: [{ index: 0, delta: { content }, finish_reason: null }],
      };
  }
  assert.equal(await collectLovableMiraReply(events()), "Hello world");
});

test("Gateway stream failure returns a safe error and does not replay", async () => {
  async function* events(): AsyncIterable<ChatEvent<typeof MIRA_GATEWAY_MODEL>> {
    yield { error: { message: "private upstream data" } };
  }
  await assert.rejects(
    collectLovableMiraReply(events()),
    (error: Error) =>
      error.message.includes("Kein automatischer") && !error.message.includes("private"),
  );
  await assert.rejects(runLovableMiraChat("system", [], "unapproved"), /nicht freigegeben/);
});
