import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { sportsCompetition, sportsCompetitions, sportsMatchLink } from "../src/lib/sports-catalog";
import { nationalApiUrl } from "../src/lib/football";
import { setSportsDbTransportForTests } from "../src/lib/sportsdb-client";
import {
  fetchSportsJson,
  loadSportsMatches,
  loadSportsTable,
  readSportsMatches,
  readSportsTable,
  refreshSportsMatches,
  resetSportsStore,
} from "../src/lib/sports-store";

const openLigaMatch = (id: number, finished: boolean, goals: [number, number] | null = null) => ({
  matchID: id,
  matchIsFinished: finished,
  matchDateTimeUTC: "2026-12-20T14:30:00Z",
  team1: { teamName: "Heim", shortName: "HEI", teamIconUrl: "https://example.test/h.png" },
  team2: { teamName: "Gast", teamIconUrl: "http://unsicher.test/g.png" },
  group: { groupName: "15. Spieltag", groupOrderID: 15 },
  matchResults: goals ? [{ resultTypeID: 2, pointsTeam1: goals[0], pointsTeam2: goals[1] }] : [],
  goals: [],
});

let requests: string[] = [];
let answer: (url: string) => unknown;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = String(input);
  requests.push(url);
  const value = answer(url);
  if (value === undefined) throw new Error("offline");
  return new Response(JSON.stringify(value));
}) as typeof fetch;

beforeEach(() => {
  resetSportsStore();
  requests = [];
  setSportsDbTransportForTests(async (path, signal) => {
    const response = await fetch(nationalApiUrl(path), { signal });
    return response.ok ? response.json() : null;
  });
});

test("the catalogue joins both sources without listing a league twice", () => {
  const all = sportsCompetitions(new Date("2026-12-28T12:00:00Z"));
  const ids = all.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids[0], "bl1");
  for (const id of ["bl2", "bl3", "dfb", "ucl", "uel", "uecl", "pl", "laliga", "seriea", "ligue1"])
    assert.ok(ids.includes(id), id);
  assert.equal(all.filter((entry) => entry.name === "Premier League").length, 1);
  assert.equal(all[0].datasets[0].season, 2026);
  assert.ok(all.every((entry) => entry.area && entry.monogram));
  // Alte Kennungen und Kürzel einzelner Datensätze führen weiter zum richtigen Wettbewerb.
  assert.equal(sportsCompetition("premier")?.id, "pl");
  assert.equal(sportsCompetition("deutschland")?.id, "nationalelf");
  assert.equal(sportsCompetition("uel2026")?.id, "uel");
  assert.equal(sportsCompetition("nba"), undefined);
  assert.equal(sportsCompetition(""), undefined);
});

test("only complete matches get a link, so /match/undefined cannot appear", async () => {
  answer = () => [openLigaMatch(77, false)];
  await loadSportsMatches("bl1");
  const match = readSportsMatches("bl1").value[0];
  assert.deepEqual(sportsMatchLink(match)?.params, { matchId: "77" });
  assert.equal(sportsMatchLink(match)?.search.comp, "bl1");
  assert.equal(sportsMatchLink({ ...match, id: undefined as never }), undefined);
  assert.equal(sportsMatchLink({ ...match, id: "Heim-Gast" }), undefined);
  assert.equal(sportsMatchLink({ ...match, home: " " }), undefined);
});

test("matches carry names, https crests and their competition, and are fetched once", async () => {
  answer = () => [openLigaMatch(1, true, [2, 1]), openLigaMatch(2, false)];
  await Promise.all([loadSportsMatches("bl1"), loadSportsMatches("bl1")]);
  await loadSportsMatches("bl1");
  assert.equal(requests.length, 1);
  const entry = readSportsMatches("bl1");
  assert.equal(entry.state, "ready");
  assert.equal(entry.partial, false);
  assert.ok(entry.confirmedAt);
  assert.equal(entry.value.length, 2);
  assert.equal(entry.value[0].homeShort, "HEI");
  assert.equal(entry.value[0].awayShort, null);
  assert.equal(entry.value[0].homeIcon, "https://example.test/h.png");
  assert.equal(entry.value[0].awayIcon, "https://unsicher.test/g.png", "nie über http");
  assert.equal(entry.value[1].homeGoals, null, "fehlender Stand wird nicht zu 0:0");
});

test("an unreachable source is reported and can be loaded again", async () => {
  answer = () => undefined;
  await loadSportsMatches("bl2");
  assert.equal(readSportsMatches("bl2").state, "failed");
  assert.equal(readSportsMatches("bl2").confirmedAt, null);
  answer = () => [openLigaMatch(3, false)];
  await loadSportsMatches("bl2");
  assert.equal(readSportsMatches("bl2").state, "ready");
});

test("a failed reload keeps the loaded matches but marks them as incomplete", async () => {
  answer = () => [openLigaMatch(4, false)];
  await loadSportsMatches("bl1");
  const confirmedAt = readSportsMatches("bl1").confirmedAt;
  answer = () => undefined;
  await loadSportsMatches("bl1", true);
  const entry = readSportsMatches("bl1");
  assert.equal(entry.state, "ready");
  assert.equal(entry.value.length, 1);
  assert.equal(entry.partial, true);
  assert.equal(entry.confirmedAt, confirmedAt);
});

test("one of two TheSportsDB lists failing leaves the league partial, not empty", async () => {
  answer = (url) =>
    url.includes("eventsnext")
      ? { events: [{ idEvent: "9", strHomeTeam: "Inter", strAwayTeam: "Roma", strStatus: "NS" }] }
      : undefined;
  await loadSportsMatches("seriea");
  const entry = readSportsMatches("seriea");
  assert.equal(entry.state, "ready");
  assert.equal(entry.partial, true);
  assert.equal(entry.confirmedAt, null);
  assert.equal(entry.value[0].competitionId, "seriea");
});

test("the minute refresh asks for the current matchday only and merges it by match", async () => {
  answer = () => [openLigaMatch(1, true, [2, 1]), openLigaMatch(2, false)];
  await loadSportsMatches("bl1");
  answer = () => [openLigaMatch(2, true, [0, 3])];
  await refreshSportsMatches("bl1");
  assert.match(requests.at(-1)!, /\/getmatchdata\/bl1$/);
  const { value } = readSportsMatches("bl1");
  assert.deepEqual(
    value.map((match) => [match.id, match.finished, match.homeGoals, match.awayGoals]),
    [
      [1, true, 2, 1],
      [2, true, 0, 3],
    ],
  );
});

test("links to an earlier season load that season beside the current one", async () => {
  answer = (url) => [openLigaMatch(url.endsWith("/2024") ? 24 : 26, true, [1, 0])];
  await loadSportsMatches("bl1@2024");
  assert.match(requests[0], /\/getmatchdata\/bl1\/2024$/);
  assert.equal(readSportsMatches("bl1@2024").value[0].season, 2024);
  assert.equal(readSportsMatches("bl1").state, "loading");
});

test("tables keep crests and tell an empty table from an unreachable one", async () => {
  answer = () => [
    { teamName: "Heim", shortName: "HEI", teamIconUrl: "https://example.test/h.png" },
  ];
  await loadSportsTable("bl1");
  assert.equal(readSportsTable("bl1").value[0].icon, "https://example.test/h.png");
  assert.equal(readSportsTable("bl1").value[0].short, "HEI");
  answer = () => ({ table: null });
  await loadSportsTable("laliga");
  assert.deepEqual(
    [readSportsTable("laliga").state, readSportsTable("laliga").value],
    ["ready", []],
  );
  answer = () => undefined;
  await loadSportsTable("ligue1");
  assert.equal(readSportsTable("ligue1").state, "failed");
  // Pokal und Länderspiele haben keine Tabelle und fragen auch keine ab.
  const before = requests.length;
  await loadSportsTable("dfb");
  assert.equal(requests.length, before);
});

test("a request that never answers ends as unavailable instead of loading forever", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const original = globalThis.fetch;
  let aborted = false;
  globalThis.fetch = ((_: string, init: RequestInit) => {
    init.signal?.addEventListener("abort", () => (aborted = true));
    return new Promise(() => {});
  }) as typeof fetch;
  const pending = fetchSportsJson("https://example.test/hängt");
  await Promise.resolve();
  t.mock.timers.tick(12_000);
  assert.deepEqual(await pending, { ok: false, value: null });
  assert.equal(aborted, true);
  globalThis.fetch = original;
});

test("at most four requests run at the same time", async () => {
  const original = globalThis.fetch;
  let running = 0;
  let most = 0;
  globalThis.fetch = (async () => {
    most = Math.max(most, ++running);
    await new Promise((resolve) => setTimeout(resolve, 2));
    running--;
    return new Response("[]");
  }) as typeof fetch;
  await Promise.all(Array.from({ length: 11 }, () => fetchSportsJson("https://example.test/x")));
  assert.equal(most, 4);
  assert.equal(running, 0);
  globalThis.fetch = original;
});
