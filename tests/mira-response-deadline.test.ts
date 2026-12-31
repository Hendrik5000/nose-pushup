import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MiraResponseTimeout,
  withMiraResponseDeadline,
} from "../src/lib/mira-response-deadline.ts";

test("a normal successful answer passes through without changing its value", async () => {
  let signal: AbortSignal | undefined;
  const response = await withMiraResponseDeadline(
    async (actualSignal) => {
      signal = actualSignal;
      return { reply: "Hallo!", model: "test-model" };
    },
    50,
    "Zeitlimit",
  );
  assert.deepEqual(response, { reply: "Hallo!", model: "test-model" });
  assert.equal(signal?.aborted, false);
});

test("a stalled provider stops waiting and cancels its request even if it never settles", async () => {
  let cancelled = false;
  const result = withMiraResponseDeadline(
    (signal) =>
      new Promise<never>(() => {
        signal.addEventListener(
          "abort",
          () => {
            cancelled = true;
          },
          { once: true },
        );
      }),
    10,
    "Mira antwortet nicht rechtzeitig.",
  );
  await assert.rejects(result, {
    name: "MiraResponseTimeout",
    message: "Mira antwortet nicht rechtzeitig.",
  });
  assert.equal(cancelled, true);
});

test("a provider error is preserved without being replaced by a timeout", async () => {
  const error = new Error("Kontingent erreicht");
  await assert.rejects(
    withMiraResponseDeadline(
      async () => {
        throw error;
      },
      50,
      "Zeitlimit",
    ),
    (caught) => caught === error && !(caught instanceof MiraResponseTimeout),
  );
});

test("the browser binds cancellation to its server call and restores the pending draft after failure", () => {
  const page = readFileSync(
    new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(page, /withMiraResponseDeadline\(\s*\(signal\)\s*=>\s*send\(\{\s*signal,/);
  assert.match(
    page,
    /catch \(e\) \{\s*if \(run && !isMiraRunWanted\(run\)\) return null;[\s\S]*?if \(away \|\| generation !== generationRef.current\) \{[\s\S]*?return null;\s*\}[\s\S]*?setPendingUserMessage\(null\);[\s\S]*?restoreMiraComposerTextAfterFailure/,
  );
  assert.match(
    page,
    /finally \{\s*if \(generation === generationRef.current\) \{\s*sendingRef.current = false;\s*setLoading\(false\);/,
  );
});

test("the Gemini SDK passes the text returned by the provider through to Mira", async (t) => {
  const { runGeminiChat } = await import("../src/lib/gemini.server.ts");
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    calls.push(url.pathname);
    assert.equal(url.hostname, "generativelanguage.googleapis.com");
    assert.equal(url.searchParams.has("key"), false);
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    assert.equal(headers.get("x-goog-api-key"), "local-test-key-not-a-credential");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.contents.at(-1).parts[0].text, "Hi");
    assert.equal(body.generationConfig.maxOutputTokens, 1200);
    return Response.json({
      candidates: [
        {
          content: { role: "model", parts: [{ text: "Hallo! Wie kann ich helfen?" }] },
          finishReason: "STOP",
        },
      ],
    });
  });
  const result = await runGeminiChat({
    apiKey: "local-test-key-not-a-credential",
    messages: [{ role: "user", content: "Hi" }],
    systemInstruction: "Kurz antworten.",
    task: "general",
    requestedModel: "gemini-3.1-flash-lite",
  });
  assert.equal(result.reply, "Hallo! Wie kann ich helfen?");
  assert.deepEqual(calls, ["/v1beta/models/gemini-3.1-flash-lite:generateContent"]);
  const hydrogen = await runGeminiChat({
    apiKey: "local-test-key-not-a-credential",
    messages: [{ role: "user", content: "Hi" }],
    systemInstruction: "Kurz antworten.",
    task: "general",
    requestedModel: "gemini-4-hydrogen",
  });
  assert.equal(hydrogen.model, "gemini-4-hydrogen");
  assert.deepEqual(calls, [
    "/v1beta/models/gemini-3.1-flash-lite:generateContent",
    "/v1beta/models/gemini-4-hydrogen:generateContent",
  ]);
});
