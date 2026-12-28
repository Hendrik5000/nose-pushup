import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fetchAiProvider, readOpenRouterReply } from "../src/lib/ai-provider-fetch.ts";
import {
  MiraResponseTimeout,
  withMiraResponseDeadline,
} from "../src/lib/mira-response-deadline.ts";

test("OpenRouter request and reply parsing share one server deadline with cancellation", () => {
  const server = readFileSync(new URL("../src/lib/super-ai.functions.ts", import.meta.url), "utf8");
  assert.match(
    server,
    /withMiraResponseDeadline\(\s*async \(signal\) => \{\s*const response = await fetchAiProvider\(/,
  );
  assert.match(server, /method: "POST",\s*signal,/);
  assert.match(
    server,
    /return readOpenRouterReply\(response, \{ complete: authoring \}\);\s*\},\s*authoring \? MIRA_AUTHORING_DEADLINE_MS : MIRA_PROVIDER_DEADLINE_MS,/,
  );
  assert.match(server, /if \(signal\.aborted\)/);
});

test("stalled transport gets aborted and late results cannot replace a timeout", async () => {
  let supplied: AbortSignal | undefined;
  let finish: ((response: Response) => void) | undefined;
  let calls = 0;
  let parses = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    calls++;
    supplied = init?.signal ?? undefined;
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const result = withMiraResponseDeadline(
    async (signal) => {
      const response = await fetchAiProvider("https://provider.test", { signal }, fetcher);
      if (signal.aborted) throw new Error("abgebrochen");
      parses++;
      return readOpenRouterReply(response);
    },
    10,
    "Zeitüberschreitung",
  );
  await assert.rejects(result, { name: "MiraResponseTimeout", message: "Zeitüberschreitung" });
  assert.equal(supplied?.aborted, true);
  finish?.(Response.json({ choices: [{ message: { content: "Verspätet" } }] }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(parses, 0);
});

test("body parsing that ignores cancellation cannot keep Mira waiting indefinitely", async () => {
  let supplied: AbortSignal | undefined;
  let settle: ((body: unknown) => void) | undefined;
  const response = {
    ok: true,
    status: 200,
    type: "basic",
    json: () =>
      new Promise((resolve) => {
        settle = resolve;
      }),
  } as Response;
  const result = withMiraResponseDeadline(
    async (signal) => {
      supplied = signal;
      return readOpenRouterReply(
        await fetchAiProvider("https://provider.test", { signal }, async () => response),
      );
    },
    10,
    "Zeitüberschreitung",
  );
  await assert.rejects(result, MiraResponseTimeout);
  assert.equal(supplied?.aborted, true);
  settle?.({ choices: [{ message: { content: "Spät" } }] });
  await new Promise((resolve) => setImmediate(resolve));
});
