import assert from "node:assert/strict";
import test from "node:test";
import {
  nativeNewsResearchWith,
  parseNativeNewsResearch,
  type NativeNewsResearchDependencies,
} from "../src/lib/native-news-research-transport";

const owner = "11111111-2222-4333-8444-555555555555";
const sessionId = "11111111-2222-4333-8444-666666666666";
const other = "22222222-2222-4333-8444-555555555555";
const input = { expectedUserId: owner, topic: "Neue Batterietechnik", confirmedFreeResearch: true };
const url = "https://www.tagesschau.de/wissen/batterie";
const unknownHost = "https://other.example.com/public/news";
const excerpt =
  "Ein öffentlicher Quellenauszug der Testquelle beschreibt den Stand der Batterieforschung und mehrere technische Ansätze im Vergleich.";
const reply = JSON.stringify({
  title: "Testartikel",
  paragraphs: [
    { text: "Der Quellenauszug beschreibt unterschiedliche technische Ansätze.", sources: [1] },
    { text: "Die Forschung wird in diesem kurzen Überblick nur zusammengefasst.", sources: [1] },
  ],
});

function request(body: unknown = input, auth = "Bearer a.b.c", method = "POST") {
  return new Request("https://alo.invalid/native/news/research", {
    method,
    headers: { authorization: auth, "content-type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}

function fixture() {
  const calls = { verify: 0, rate: 0, scope: 0, search: 0, read: 0, compose: 0 };
  const proof = {
    owner,
    sessionId,
    model: "openrouter/free" as const,
    credential: "shared-server-only" as const,
    zeroChargeVerified: true as const,
    paidAddOnsDisabled: true as const,
  };
  let active = true;
  let answer = reply;
  let provider = "openrouter";
  let model = "openrouter/free";
  let liveness: "never" | "search" | "read" | "compose" = "never";
  let hits = [{ title: "Testquelle", url, snippet: excerpt }];
  const deps: NativeNewsResearchDependencies = {
    async verify(token) {
      calls.verify++;
      assert.equal(token, "a.b.c");
      return { userId: owner, claims: { sub: owner, is_anonymous: false, session_id: sessionId } };
    },
    checkRate(id) {
      calls.rate++;
      assert.equal(id, owner);
    },
    async activeFreeScope(scope) {
      calls.scope++;
      assert.deepEqual(scope, { owner, sessionId });
      return active ? proof : null;
    },
    async search(topic, signal) {
      calls.search++;
      assert.equal(topic, input.topic);
      assert(!signal.aborted);
      if (liveness === "search") active = false;
      return hits;
    },
    async read(source, signal) {
      calls.read++;
      assert.equal(source, url);
      assert(!signal.aborted);
      if (liveness === "read") active = false;
      return excerpt;
    },
    async composeFree(prompt, scope, signal) {
      calls.compose++;
      assert.deepEqual(scope, { owner, sessionId });
      assert(!signal.aborted);
      const data = JSON.parse(prompt);
      assert.equal(data.topic, input.topic);
      assert(data.sources.every((source: { id: number }) => source.id === 1));
      assert(!prompt.includes(owner));
      assert(!prompt.includes(sessionId));
      if (liveness === "compose") active = false;
      return { reply: answer, provider, model };
    },
  };
  return {
    deps,
    calls,
    proof,
    setActive: (next: boolean) => {
      active = next;
    },
    setReply: (next: string) => {
      answer = next;
    },
    setProvider: (next: string, nextModel: string) => {
      provider = next;
      model = nextModel;
    },
    expireAfter: (next: typeof liveness) => {
      liveness = next;
    },
    setHits: (next: typeof hits) => {
      hits = next;
    },
    run: (req = request()) => nativeNewsResearchWith(req, deps),
  };
}

test("only explicit bounded topic requests; rejects client model, URL, credentials and missing confirmation", async () => {
  assert.deepEqual(parseNativeNewsResearch(input), input);
  for (const bad of [
    { ...input, confirmedFreeResearch: false },
    { ...input, confirmedFreeResearch: "true" },
    { ...input, apiKey: "synthetic" },
    { ...input, provider: "google" },
    { ...input, model: "paid-model" },
    { ...input, sources: [url] },
    { ...input, topic: "https://example.com" },
    { ...input, topic: "abc@example.com" },
    { ...input, topic: "sk-test_secret" },
    { ...input, topic: "x".repeat(200) },
    { ...input, topic: "Batterie\nForschung" },
  ]) {
    assert.equal(parseNativeNewsResearch(bad), null);
    const f = fixture();
    assert.equal((await f.run(request(bad))).status, 400);
    assert.equal(f.calls.search, 0);
    assert.equal(f.calls.compose, 0);
  }
  const f = fixture();
  assert.equal((await f.run(request(input, "bad"))).status, 401);
  assert.equal((await f.run(request(input, "Bearer a.b.c", "GET"))).status, 405);
  assert.equal((await f.run(request({ ...input, topic: "x".repeat(3000) }))).status, 400);
});

test("wrong account, guest or missing verified session cannot start research", async () => {
  for (const claims of [
    { sub: owner, is_anonymous: true, session_id: sessionId },
    { sub: owner, is_anonymous: false },
    { sub: other, is_anonymous: false, session_id: sessionId },
  ]) {
    const f = fixture();
    f.deps.verify = async () => ({ userId: owner, claims });
    assert.equal((await f.run()).status, 403);
    assert.equal(f.calls.search, 0);
  }
  const f = fixture();
  assert.equal((await f.run(request({ ...input, expectedUserId: other }))).status, 403);
  assert.equal(f.calls.search, 0);
  f.deps.checkRate = () => {
    throw Error("blocked");
  };
  assert.equal((await f.run()).status, 429);
  assert.equal(f.calls.search, 0);
});

test("no upstream search without exact owner/session verified zero-charge shared capability", async () => {
  for (const patch of [
    { model: "paid" },
    { credential: "personal" },
    { zeroChargeVerified: false },
    { paidAddOnsDisabled: false },
    { owner: other },
    { sessionId: other },
  ]) {
    const f = fixture();
    f.deps.activeFreeScope = async () => ({ ...f.proof, ...patch }) as typeof f.proof;
    assert.equal((await f.run()).status, 503);
    assert.equal(f.calls.search, 0);
    assert.equal(f.calls.compose, 0);
  }
  const f = fixture();
  f.setActive(false);
  assert.equal((await f.run()).status, 503);
  assert.equal(f.calls.search, 0);
});

test("shared research returns only actual retrieved source IDs and clear non-verification notice", async () => {
  const f = fixture();
  const response = await f.run();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.equal(result.kind, "mira-source-summary");
  assert.match(result.notice, /nicht unabhängig verifiziert/);
  assert.deepEqual(
    result.article.sources.map((s: { url: string; kind: string }) => [s.url, s.kind]),
    [[url, "page"]],
  );
  assert.deepEqual(result.article.paragraphs[0].sources, [1]);
  assert.equal(f.calls.search, 1);
  assert.equal(f.calls.read, 1);
  assert.equal(f.calls.compose, 1);
  assert(!JSON.stringify(result).includes(owner));
  assert(!JSON.stringify(result).includes(sessionId));
});

test("unknown hosts are never fetched; actual search snippet remains labelled, private URLs rejected", async () => {
  const f = fixture();
  f.setHits([
    { title: "Private", url: "https://example.com/account", snippet: excerpt },
    { title: "Local", url: "https://127.0.0.1/news", snippet: excerpt },
    { title: "Extern", url: unknownHost, snippet: excerpt },
  ]);
  const response = await f.run();
  assert.equal(response.status, 200);
  assert.equal(f.calls.read, 0);
  const result = await response.json();
  assert.deepEqual(
    result.article.sources.map((s: { url: string; kind: string }) => [s.url, s.kind]),
    [[unknownHost, "snippet"]],
  );
});

test("invented source IDs, invalid article and wrong provider are rejected with no retry", async () => {
  for (const badReply of [
    "invalid",
    reply.replace(/\[1\]/g, "[99]"),
    reply.replace("Testartikel", "https://evil.example"),
  ]) {
    const f = fixture();
    f.setReply(badReply);
    const response = await f.run();
    assert.equal(response.status, 503);
    assert.equal(f.calls.compose, 1);
    assert(!JSON.stringify(await response.json()).includes(badReply));
  }
  for (const [provider, model] of [
    ["google", "gemini"],
    ["openrouter", "paid-model"],
  ]) {
    const f = fixture();
    f.setProvider(provider, model);
    assert.equal((await f.run()).status, 503);
    assert.equal(f.calls.compose, 1);
  }
});

test("revoked session or free proof during search/read prevents compose and after compose prevents disclosure", async () => {
  for (const stage of ["search", "read", "compose"] as const) {
    const f = fixture();
    f.expireAfter(stage);
    assert.equal((await f.run()).status, 503);
    assert.equal(f.calls.compose, stage === "compose" ? 1 : 0);
  }
  const f = fixture();
  f.setHits([]);
  assert.equal((await f.run()).status, 503);
  assert.equal(f.calls.compose, 0);
});

test("a lost free/session proof never revives the same request when the lease returns", async () => {
  const f = fixture();
  let failed = false;
  const original = f.deps.activeFreeScope;
  f.deps.activeFreeScope = async (scope) => {
    if (f.calls.read && !failed) {
      failed = true;
      return null;
    }
    return original(scope);
  };
  assert.equal((await f.run()).status, 503);
  assert(failed);
  assert.equal(f.calls.compose, 0);
});
