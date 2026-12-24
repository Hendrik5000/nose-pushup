import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCoachChatGate, isVerifiedCoachAccount } from "../src/lib/coach-safety";
import {
  assertPublicHttpUrl,
  fetchBrowserAgentPage,
  setBrowserAgentFetchForTests,
} from "../src/lib/browser-agent.server";
test("paid coach requires explicit nonanonymous verified claim tied to current auth user", () => {
  assert.equal(isVerifiedCoachAccount({ sub: "A", is_anonymous: false }, "A"), true);
  for (const claims of [
    null,
    {},
    { sub: "A", is_anonymous: true },
    { sub: "B", is_anonymous: false },
    { sub: "A" },
  ])
    assert.equal(isVerifiedCoachAccount(claims, "A"), false);
  for (const name of ["coach-chat.functions.ts", "coach.functions.ts", "coach-plan.functions.ts"]) {
    const s = readFileSync(new URL("../src/lib/" + name, import.meta.url), "utf8");
    const handler = s.slice(s.indexOf(".handler("));
    assert.match(s, /middleware\(\[requireSupabaseAuth\]\)/);
    assert.ok(handler.indexOf("isVerifiedCoachAccount(context.claims, userId)") >= 0);
    assert.ok(
      handler.indexOf("isVerifiedCoachAccount(context.claims, userId)") < handler.indexOf(".from("),
    );
    assert.ok(
      handler.indexOf("isVerifiedCoachAccount(context.claims, userId)") <
        handler.indexOf("LOVABLE_API_KEY"),
    );
  }
});
test("chat request gate counts failed attempts, blocks concurrency, enforces per-instance limits", () => {
  let t = Date.parse("2026-12-22T00:00:00Z");
  const gate = createCoachChatGate(() => t);
  const a = gate.acquire("A");
  assert.throws(() => gate.acquire("A"));
  a();
  gate.acquire("A")();
  assert.throws(() => gate.acquire("A"));
  for (let i = 0; i < 8; i++) {
    t += 60_001;
    gate.acquire("A")();
  }
  assert.throws(() => gate.acquire("A"));
  t += 86400_000;
  gate.acquire("A")();
  const hooks = ["B", "C", "D", "E"].map((x) => gate.acquire(x));
  assert.throws(() => gate.acquire("F"));
  hooks.forEach((x) => x());
});
test("only fixed HTTPS exact hosts; arbitrary public, rebinding, localhost, IPv6, credentials and port never reach fetch", async () => {
  let calls = 0;
  setBrowserAgentFetchForTests(async () => {
    calls++;
    return new Response("<title>OK</title>");
  });
  try {
    for (const url of [
      "https://127.0.0.1/",
      "https://[::1]/",
      "https://[::ffff:127.0.0.1]/",
      "https://169.254.169.254/",
      "https://2130706433/",
      "https://localhost/",
      "https://private.internal/",
      "https://github.com.attacker.test/",
      "https://attacker-controlled.test/",
      "https://user:pass@github.com/",
      "https://@github.com/",
      "https://github.com:8443/",
      "https://github.com./",
      "https://%67ithub.com/",
      "https:github.com",
      "http://github.com/",
      "https://github.com\\@foo.test/",
    ]) {
      assert.throws(() => assertPublicHttpUrl(url));
      await assert.rejects(fetchBrowserAgentPage(url));
    }
    assert.equal(calls, 0);
    const page = await fetchBrowserAgentPage("https://github.com/#a");
    assert.equal(calls, 1);
    assert.equal(page.url, "https://github.com/");
    assert.equal(page.title, "OK");
  } finally {
    setBrowserAgentFetchForTests();
  }
});
test("even redirects to another trusted site are not followed; body size checked before and during read", async () => {
  let calls = 0;
  setBrowserAgentFetchForTests(async (_url, init) => {
    calls++;
    assert.equal(init?.redirect, "manual");
    return new Response(null, { status: 302, headers: { location: "https://github.com/" } });
  });
  try {
    await assert.rejects(fetchBrowserAgentPage("https://www.tagesschau.de/"), /Weiterleitungen/);
    assert.equal(calls, 1);
    setBrowserAgentFetchForTests(
      async () => new Response("x", { headers: { "content-length": "3000001" } }),
    );
    await assert.rejects(fetchBrowserAgentPage("https://github.com/"), /zu groß/);
    setBrowserAgentFetchForTests(async () => new Response(new Uint8Array(3_000_001)));
    await assert.rejects(fetchBrowserAgentPage("https://github.com/"), /zu groß/);
  } finally {
    setBrowserAgentFetchForTests();
  }
});
