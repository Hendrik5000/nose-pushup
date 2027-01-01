import assert from "node:assert/strict";
import { test } from "node:test";
import { createSportsDbReader } from "../src/lib/sportsdb.server";
import { SPORTS_DB_BASE, sportsDbRequest } from "../src/lib/sportsdb-policy";
import { fetchSportsDbJson, setSportsDbTransportForTests } from "../src/lib/sportsdb-client";

test("the public proxy canonicalizes only approved endpoints and exact parameters", () => {
  for (const [path, collection] of [
    ["eventsnextleague.php?id=4335", "events"],
    ["eventspastleague.php?id=4332", "events"],
    ["lookuptable.php?l=4334&s=2026-2027", "table"],
    ["search_all_teams.php?l=German%20Bundesliga", "teams"],
    ["lookupevent.php?id=123456", "events"],
    ["lookupeventstats.php?id=123456", "eventstats"],
  ]) {
    assert.deepEqual(sportsDbRequest(path), { path, collection });
  }
  assert.deepEqual(sportsDbRequest("lookuptable.php?s=2026-2027&l=4334"), {
    path: "lookuptable.php?l=4334&s=2026-2027",
    collection: "table",
  });
  for (const path of [
    "https://localhost/private",
    "//evil.example/path",
    "../lookupevent.php?id=123",
    "lookupevent.php?id=123&url=https://evil.example",
    "lookupevent.php?id=123&id=456",
    "lookupevent.php?id=0001",
    "lookupeventstats.php?id=1234567890123456",
    "lookupevent.php?id=123#secret",
    "lookupevent.php?id=%0A123",
    "searchteams.php?t=Arsenal",
    "eventsnextleague.php?id=9999",
    "lookuptable.php?l=4334&s=2026-2028",
    "search_all_teams.php?l=private-data",
  ]) {
    assert.equal(sportsDbRequest(path), null, path);
  }
});

test("same-origin client boundary never forwards a full URL or unsupported input", async () => {
  const calls: string[] = [];
  setSportsDbTransportForTests(async (path) => {
    calls.push(path);
    return { events: null };
  });
  try {
    assert.deepEqual(await fetchSportsDbJson("eventsnextleague.php?id=4335"), { events: null });
    assert.equal(await fetchSportsDbJson("https://evil.example/"), null);
    assert.equal(await fetchSportsDbJson("lookupevent.php?id=123&secret=1"), null);
    const stop = new AbortController();
    stop.abort();
    assert.throws(() => fetchSportsDbJson("lookupevent.php?id=123", stop.signal));
    assert.deepEqual(calls, ["eventsnextleague.php?id=4335"]);
  } finally {
    setSportsDbTransportForTests();
  }
});

test("public results coalesce and cache; upstream request has fixed HTTPS host and no credentials", async () => {
  let now = 1000;
  let calls = 0;
  const reader = createSportsDbReader(
    async (url, init) => {
      calls++;
      assert.equal(url, SPORTS_DB_BASE + "/eventsnextleague.php?id=4335");
      assert.equal(init?.credentials, "omit");
      assert.equal(init?.redirect, "error");
      assert.deepEqual(init?.headers, { Accept: "application/json" });
      return Response.json({ events: [{ idEvent: "77" }], error: "irrelevant" });
    },
    () => now,
  );
  const both = await Promise.all([
    reader("eventsnextleague.php?id=4335"),
    reader("eventsnextleague.php?id=4335"),
  ]);
  assert.deepEqual(both, [{ events: [{ idEvent: "77" }] }, { events: [{ idEvent: "77" }] }]);
  assert.equal(calls, 1);
  assert.deepEqual(await reader("eventsnextleague.php?id=4335"), both[0]);
  assert.equal(calls, 1);
  now += 60_001;
  await reader("eventsnextleague.php?id=4335");
  assert.equal(calls, 2);
});

test("malformed, redirect, too-large and failed responses do not become fabricated empty games", async () => {
  let attempts = 0;
  const responses = [
    () => Response.json({ error: "free limit" }),
    () => new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }),
    () => new Response("{}", { headers: { "content-length": "1048577" } }),
    () => new Response("x".repeat(1_048_577)),
    () => new Response(null, { status: 403 }),
    () => Response.json({ events: null }),
  ];
  const reader = createSportsDbReader(async () => responses[attempts++]());
  for (let id = 1; id <= 5; id++) assert.equal(await reader("lookupevent.php?id=" + id), null);
  assert.deepEqual(await reader("lookupevent.php?id=6"), { events: null });
  assert.equal(attempts, 6);
  assert.equal(await reader("lookupevent.php?id=5"), null, "failed result has a brief backoff");
  assert.equal(attempts, 6);
});

test("process-local request cap and provider 429 cooldown do not retry or select paid access", async () => {
  let now = 100;
  let calls = 0;
  const reader = createSportsDbReader(
    async () => {
      calls++;
      return Response.json({ events: [] });
    },
    () => now,
  );
  for (let id = 1; id <= 24; id++)
    assert.deepEqual(await reader("lookupevent.php?id=" + id), { events: [] });
  assert.equal(await reader("lookupevent.php?id=99"), null);
  assert.equal(calls, 24);
  now += 60_001;
  assert.deepEqual(await reader("lookupevent.php?id=99"), { events: [] });
  assert.equal(calls, 25);
  let limited = 0;
  const rateLimited = createSportsDbReader(
    async () => {
      limited++;
      return new Response(null, { status: 429 });
    },
    () => now,
  );
  assert.equal(await rateLimited("lookupevent.php?id=1"), null);
  assert.equal(await rateLimited("lookupevent.php?id=2"), null);
  assert.equal(limited, 1);
  now += 60_001;
  assert.equal(await rateLimited("lookupevent.php?id=2"), null);
  assert.equal(limited, 2);
});

test("a hung upstream request is aborted and returns unavailable", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = false;
  const reader = createSportsDbReader(async (_url, init) => {
    init?.signal?.addEventListener("abort", () => (aborted = true));
    return new Promise(() => {});
  });
  const result = reader("lookupevent.php?id=123");
  await Promise.resolve();
  t.mock.timers.tick(7_000);
  assert.equal(await result, null);
  assert.equal(aborted, true);
});
