import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inspectGeminiModelAccess } from "../src/lib/gemini-access.server.ts";

test("Gemini access check performs one metadata-only GET to the approved model with key header and no redirect", async () => {
  const key = "SYNTHETIC_GEMINI_TEST_KEY";
  let calls = 0;
  const fetcher: typeof fetch = async (input, init) => {
    calls++;
    assert.equal(
      input,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen",
    );
    assert.equal(init?.method, "GET");
    assert.equal(init?.body, undefined);
    assert.equal(init?.redirect, "manual");
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), key);
    return Response.json({
      name: "models/gemini-4-hydrogen",
      supportedGenerationMethods: ["generateContent"],
      description: key,
    });
  };
  const result = await inspectGeminiModelAccess(key, "auto", fetcher);
  assert.equal(result.available, true);
  assert.match(result.message, /Keine KI-Antwort erzeugt/);
  assert.doesNotMatch(result.message, new RegExp(key));
  assert.equal(calls, 1);
});

test("Gemini metadata rejects errors, malformed models and redirects without returning raw values", async () => {
  const secret = "SYNTHETIC_PRIVATE_ERROR";
  const responses = [
    Response.json(
      {
        error: {
          code: 400,
          status: "INVALID_ARGUMENT",
          message: secret,
          details: [{ reason: "API_KEY_INVALID", metadata: { secret } }],
        },
      },
      { status: 400 },
    ),
    Response.json({ name: "models/other", supportedGenerationMethods: ["generateContent"] }),
    new Response(secret, { status: 302, headers: { location: "https://wrong.example" } }),
    Response.json({ name: "models/gemini-3.1-flash-lite", supportedGenerationMethods: [] }),
  ];
  for (const response of responses) {
    let calls = 0;
    const fetcher: typeof fetch = async (input, init) => {
      calls++;
      assert.equal(
        input,
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite",
      );
      assert.equal(init?.method, "GET");
      return response;
    };
    const result = await inspectGeminiModelAccess(secret, "gemini-3.1-flash-lite", fetcher);
    assert.equal(result.available, false);
    if (response.status === 400) assert.match(result.message, /ungültig oder abgelaufen/);
    assert.doesNotMatch(result.message, /SYNTHETIC_PRIVATE_ERROR|wrong\.example/);
    assert.equal(calls, 1);
  }
  await assert.rejects(
    inspectGeminiModelAccess(secret, "../../other", async () => {
      throw new Error("must not fetch");
    }),
    /nicht freigegeben/,
  );
});

test("metadata check is opt-in, account-bound and does not send a key in the browser payload", () => {
  const server = readFileSync("src/lib/mira-account-keys.functions.ts", "utf8");
  const check = server.slice(server.indexOf("export const checkMyGeminiAccountAccess"));
  assert.match(check, /middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(
    check,
    /assertMiraAccountIdentity\(\s*data\.expectedUserId,\s*context\.userId,\s*context\.claims,?\s*\)/,
  );
  assert.match(check, /readMiraAccountKeyForRequest\(context.userId, sessionId, "google"\)/);
  assert.match(check, /inspectGeminiModelAccess\(key, data.model\)/);
  const ui = readFileSync("src/components/AiProviderSettings.tsx", "utf8");
  assert.match(ui, /Gemini-API-Zugriff prüfen/);
  assert.match(ui, /checkGeminiAccess\(\{ data: \{ expectedUserId: currentUserId, model \} \}\)/);
});
