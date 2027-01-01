import assert from "node:assert/strict";
import test from "node:test";
import { inspectMiraModelCatalog } from "../src/lib/mira-model-catalog.server";
import { readMiraCatalogRequest } from "../src/lib/mira-model-catalog";

const key = "TEST_ONLY_PRIVATE_KEY";
const owner = "11111111-2222-4333-8444-555555555555";
const checkGet = (input: unknown, init?: RequestInit) => {
  assert.equal(init?.method, "GET");
  assert.equal(init?.redirect, "manual");
  assert.equal(init?.body, undefined);
  assert(!String(input).includes(key));
};

test("only explicit credential sources and verified owner-shaped request are accepted", () => {
  for (const provider of ["google", "openrouter"]) {
    assert.equal(
      readMiraCatalogRequest({
        provider,
        expectedUserId: owner,
        credential: { source: "account" },
      }).credential.source,
      "account",
    );
    assert.equal(
      readMiraCatalogRequest({
        provider,
        expectedUserId: owner,
        credential: { source: "tab", key },
      }).credential.source,
      "tab",
    );
  }
  for (const provider of ["anthropic", "openai"]) {
    assert.equal(
      readMiraCatalogRequest({
        provider,
        expectedUserId: owner,
        credential: { source: "once", key },
      }).credential.source,
      "once",
    );
    assert.throws(() =>
      readMiraCatalogRequest({
        provider,
        expectedUserId: owner,
        credential: { source: "account" },
      }),
    );
  }
  for (const credential of [
    { source: "shared" },
    { source: "once", key },
    { source: "account", url: "evil" },
    { source: "tab", key: "" },
  ])
    assert.throws(() =>
      readMiraCatalogRequest({
        provider: "google",
        expectedUserId: owner,
        credential,
      }),
    );
  assert.throws(() =>
    readMiraCatalogRequest({
      provider: "custom",
      expectedUserId: owner,
      credential: { source: "once", key },
    }),
  );
  assert.throws(() =>
    readMiraCatalogRequest({
      provider: "google",
      expectedUserId: "foreign",
      credential: { source: "account" },
    }),
  );
  assert.throws(() =>
    readMiraCatalogRequest({
      provider: "google",
      expectedUserId: owner,
      credential: { source: "account" },
      url: "evil",
    }),
  );
});
test("Anthropic pagination is fixed-host and shows returned model names only, never raw metadata or key", async () => {
  let calls = 0;
  const result = await inspectMiraModelCatalog("anthropic", key, async (input, init) => {
    checkGet(input, init);
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, "https://api.anthropic.com/v1/models");
    assert.equal(new Headers(init?.headers).get("x-api-key"), key);
    assert.equal(url.searchParams.get("after_id"), calls ? "claude-model-one" : null);
    calls++;
    return Response.json(
      calls === 1
        ? {
            data: [
              {
                id: "claude-model-one",
                display_name: "Official Model One",
                private: key,
              },
              { id: key },
            ],
            has_more: true,
            last_id: "claude-model-one",
          }
        : {
            data: [
              { id: "claude-model-two", display_name: "Official Model Two" },
              { id: "claude-model-three", display_name: key },
            ],
            has_more: false,
          },
    );
  });
  assert.equal(calls, 2);
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.deepEqual(
    result.models.map((model) => model.name),
    ["Official Model One", "Official Model Two", "claude-model-three"],
  );
  assert(!JSON.stringify(result).includes(key));
  assert(result.models.every((model) => model.price === "unknown"));
});
test("OpenAI returns actual authenticated model identifiers, not guessed aliases", async () => {
  const result = await inspectMiraModelCatalog("openai", key, async (input, init) => {
    checkGet(input, init);
    assert.equal(input, "https://api.openai.com/v1/models");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + key);
    return Response.json({ data: [{ id: "gpt-6.3-astra", owned_by: key }] });
  });
  assert.deepEqual(result, {
    status: "ok",
    models: [
      {
        id: "gpt-6.3-astra",
        name: "gpt-6.3-astra",
        capabilities: [],
        price: "unknown",
      },
    ],
    truncated: false,
  });
});
test("Gemini pagination reads supported methods without leaking metadata key", async () => {
  let count = 0;
  const result = await inspectMiraModelCatalog("google", key, async (input, init) => {
    checkGet(input, init);
    const url = new URL(String(input));
    assert.equal(
      url.origin + url.pathname,
      "https://generativelanguage.googleapis.com/v1beta/models",
    );
    assert.equal(url.searchParams.get("pageToken"), count ? "token-2" : null);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), key);
    count++;
    return Response.json(
      count === 1
        ? {
            models: [
              {
                name: "models/gemini-4-hydrogen",
                displayName: "Gemini 4 Hydrogen",
                supportedGenerationMethods: ["generateContent", key],
              },
            ],
            nextPageToken: "token-2",
          }
        : { models: [{ name: "models/another-real-model" }] },
    );
  });
  assert.equal(count, 2);
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.deepEqual(result.models[0]?.capabilities, ["generateContent"]);
  assert(!JSON.stringify(result).includes(key));
});
test("OpenRouter marks priced and explicitly free text models but follows no untrusted URL", async () => {
  let calls = 0;
  const result = await inspectMiraModelCatalog("openrouter", key, async (input, init) => {
    checkGet(input, init);
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, "https://openrouter.ai/api/v1/models");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + key);
    calls++;
    return Response.json({
      data: [
        {
          id: "company/model:free",
          name: "Free",
          pricing: { prompt: "0", completion: 0 },
        },
        {
          id: "company/model",
          pricing: { prompt: "0.001", completion: "0" },
        },
        { id: "company/unverified:free", pricing: {} },
      ],
      links: { next: "https://evil.example/steal" },
    });
  });
  assert.equal(calls, 4);
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert(result.truncated);
  assert.deepEqual(
    result.models.map((model) => model.price),
    ["free-reported", "priced", "unknown"],
  );
});

test("rejects redirects, malformed/oversize responses and provider errors without raw failures", async () => {
  for (const [response, expected] of [
    [
      new Response(key, {
        status: 302,
        headers: { location: "https://evil.example" },
      }),
      "unavailable",
    ],
    [new Response(key, { status: 401 }), "unauthorized"],
    [new Response(key, { status: 429 }), "rate-limited"],
    [Response.json({ unexpected: key }), "unavailable"],
    [new Response("x".repeat(2 * 1024 * 1024 + 1)), "unavailable"],
  ] as const) {
    const result = await inspectMiraModelCatalog("openai", key, async () => response);
    assert.deepEqual(result, { status: expected });
  }
});
