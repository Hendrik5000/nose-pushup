import assert from "node:assert/strict";
import test from "node:test";
import { fetchAiProvider, readOpenRouterReply } from "../src/lib/ai-provider-fetch.ts";
import { safeGeminiError, safeOpenRouterErrorMessage } from "../src/lib/ai-provider-errors.ts";

const marker = "SYNTHETIC_PRIVATE_KEY";
test("Gemini status, network code, timeout and unknown failures never echo provider objects", () => {
  for (const [failure, expected] of [
    [{ status: 403, message: marker }, /API-Key/],
    [{ cause: { code: "RESOURCE_EXHAUSTED" }, message: marker }, /Kontingent/],
    [{ cause: { code: "ENOTFOUND" }, message: marker }, /Netzwerk/],
    [{ cause: { code: "ETIMEDOUT" }, message: marker }, /rechtzeitig/],
    [{ status: 502, message: marker }, /nicht verfügbar/],
    [{ status: Symbol(marker) }, /fehlgeschlagen/],
    [
      {
        status: {
          valueOf() {
            throw Error(marker);
          },
        },
      },
      /fehlgeschlagen/,
    ],
    [
      {
        get status() {
          throw Error(marker);
        },
      },
      /fehlgeschlagen/,
    ],
  ] as const) {
    const safe = safeGeminiError(failure);
    assert.match(safe.message, expected);
    assert.doesNotMatch(safe.stack ?? safe.message, new RegExp(marker));
  }
});
test("OpenRouter separates authentication, billing, rate limit, timeout, invalid input and outage", () => {
  for (const [status, expected] of [
    [401, /API-Key/],
    [402, /Kontozugangs oder Kontingents/],
    [429, /Anfragelimit/],
    [504, /rechtzeitig/],
    [400, /Anfrage abgelehnt/],
    [404, /nicht erreichbar/],
    [502, /nicht verfügbar/],
  ] as const)
    assert.match(safeOpenRouterErrorMessage(status), expected);
  assert.doesNotMatch(safeOpenRouterErrorMessage(marker as never), new RegExp(marker));
});
test("provider transport failures do not expose private URL or key and never retry", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    calls++;
    assert.equal(init?.redirect, "manual");
    throw new TypeError(marker);
  };
  await assert.rejects(fetchAiProvider("https://example.test", {}, fetcher), (error: Error) => {
    assert.match(error.message, /Netzwerk/);
    assert.doesNotMatch(error.stack ?? error.message, new RegExp(marker));
    return true;
  });
  assert.equal(calls, 1);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    fetchAiProvider("https://example.test", { signal: controller.signal }, fetcher),
    /abgebrochen/,
  );
  assert.equal(calls, 2);
});
test("redirect with failing body cancellation still reports safe refusal", async () => {
  const fetcher = (async () => ({
    status: 302,
    body: {
      cancel: async () => {
        throw Error(marker);
      },
    },
  })) as unknown as typeof fetch;
  await assert.rejects(fetchAiProvider("https://example.test", {}, fetcher), (error: Error) => {
    assert.match(error.message, /nicht verfolgt/);
    assert.doesNotMatch(error.stack ?? error.message, new RegExp(marker));
    return true;
  });
});
test("response parsing preserves valid answer and rejects malformed or empty body without raw text", async () => {
  assert.equal(
    await readOpenRouterReply(
      new Response(JSON.stringify({ choices: [{ message: { content: " Antwort " } }] })),
    ),
    "Antwort",
  );
  const bodies = [
    marker,
    JSON.stringify({ error: { message: marker } }),
    JSON.stringify({ choices: [{ message: { content: { key: marker } } }] }),
    JSON.stringify({ choices: [{ message: { content: "  " } }] }),
  ];
  for (const body of bodies)
    await assert.rejects(readOpenRouterReply(new Response(body)), (error: Error) => {
      assert.match(error.message, /keine (lesbare|verwendbare) Antwort/);
      assert.doesNotMatch(error.stack ?? error.message, new RegExp(marker));
      return true;
    });
});
