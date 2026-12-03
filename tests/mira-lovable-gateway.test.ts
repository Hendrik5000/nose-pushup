import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PaymentRequiredError } from "@lovable.dev/ai-gateway";
import {
  buildLovableMiraMessages,
  extractLovableChatText,
  safeLovableGatewayError,
} from "../src/lib/lovable-mira.server.ts";

test("Lovable messages retain system text and attach only validated images to user turns", () => {
  const messages = buildLovableMiraMessages("Systemregeln", [
    { role: "assistant", content: "Frühere Antwort" },
    {
      role: "user",
      content: "Was ist auf dem Foto?\nDateiinhalt",
      attachments: [
        {
          name: "Foto.png",
          mime: "image/png",
          size: 8,
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
        { name: "Notiz.txt", mime: "text/plain", size: 11, text: "Dateiinhalt" },
      ],
    },
  ]);
  assert.deepEqual(messages[0], { role: "system", content: "Systemregeln" });
  assert.deepEqual(messages[1], { role: "assistant", content: "Frühere Antwort" });
  const user = messages[2];
  assert.equal(user?.role, "user");
  assert.ok(user && Array.isArray(user.content));
  assert.deepEqual(user.content, [
    { type: "text", text: "Was ist auf dem Foto?\nDateiinhalt" },
    {
      type: "image_url",
      image_url: { url: "data:image/png;base64,iVBORw0KGgo=" },
    },
  ]);
});

test("Lovable stream extraction keeps text and explicit refusals without a second request", () => {
  const textEvent = {
    object: "chat.completion.chunk",
    id: "test",
    created: 1,
    model: "google/gemini-3-flash-preview",
    choices: [{ index: 0, finish_reason: null, delta: { content: "Hallo" } }],
  } satisfies Parameters<typeof extractLovableChatText>[0];
  const refusalEvent = {
    object: "chat.completion.chunk",
    id: "test",
    created: 1,
    model: "google/gemini-3-flash-preview",
    choices: [{ index: 0, finish_reason: "stop", delta: { refusal: "Dabei kann ich nicht helfen." } }],
  } satisfies Parameters<typeof extractLovableChatText>[0];
  assert.equal(extractLovableChatText(textEvent), "Hallo");
  assert.equal(extractLovableChatText(refusalEvent), "Dabei kann ich nicht helfen.");
});

test("Lovable errors stay actionable without exposing upstream details", () => {
  const marker = "DO_NOT_EXPOSE_UPSTREAM_DETAILS";
  const safe = safeLovableGatewayError(new PaymentRequiredError(marker));
  assert.match(safe.message, /Lovable-Guthaben/);
  assert.doesNotMatch(safe.message, new RegExp(marker));
  const unknown = safeLovableGatewayError(new Error(marker));
  assert.match(unknown.message, /bewusst erneut/);
  assert.doesNotMatch(unknown.message, new RegExp(marker));
});

test("Mira uses the official server SDK without a browser key or a second HTTP provider path", () => {
  const helper = readFileSync(
    new URL("../src/lib/lovable-mira.server.ts", import.meta.url),
    "utf8",
  );
  const server = readFileSync(new URL("../src/lib/super-ai.functions.ts", import.meta.url), "utf8");
  assert.match(helper, /streamChatCompletion\(/);
  assert.match(helper, /model: LOVABLE_MIRA_MODEL/);
  assert.doesNotMatch(helper, /fetch\(|fetchAiProvider|LOVABLE_API_KEY|apiKey:/);
  assert.match(server, /await import\(\s*"@\/lib\/lovable-mira\.server"\s*\)/);
  assert.equal((server.match(/await fetchAiProvider\(/g) ?? []).length, 1);
});
