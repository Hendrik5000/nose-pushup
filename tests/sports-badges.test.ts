import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  createBadgeIndex,
  findSportsBadge,
  parseSportsDbTeams,
  rememberSportsTeams,
  reportBrokenBadge,
  requestSportsBadge,
  resetSportsBadges,
  retrySportsBadges,
  sportsBadgeSources,
  sportsTeamListPath,
} from "../src/lib/sports-badges";
import { sportsCompetitions } from "../src/lib/sports-catalog";
import { loadSportsMatches, resetSportsStore } from "../src/lib/sports-store";
import { setSportsDbTransportForTests } from "../src/lib/sportsdb-client";

const DB = "https://r2.thesportsdb.com/images/media/team/badge/abc123.png";
const teamList = (...teams: [name: string, alternate: string, badge: unknown][]) => ({
  teams: teams.map(([strTeam, strTeamAlternate, strBadge]) => ({
    strTeam,
    strTeamAlternate,
    strBadge,
  })),
});
const none = async () => null;

beforeEach(() => resetSportsBadges());

test("Wikimedia thumbnails are requested in a width Wikimedia still serves", () => {
  const thumb = (width: number, name = "Logo.svg.png") =>
    `https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Logo.svg/${width}px-${name}`;
  assert.deepEqual(sportsBadgeSources(thumb(200), 20), [thumb(60), thumb(200)]);
  assert.deepEqual(sportsBadgeSources(thumb(200), 48), [thumb(120), thumb(200)]);
  // Kein doppelter Abruf, wenn die Breite schon stimmt.
  assert.deepEqual(sportsBadgeSources(thumb(120), 48), [thumb(120)]);
  // Ein Rasterbild wird nie größer angefragt, als es sicher vorliegt.
  assert.equal(sportsBadgeSources(thumb(100, "Logo.png"), 48)[0], thumb(60, "Logo.png"));
  assert.equal(sportsBadgeSources(thumb(15, "Logo.png"), 48)[0], thumb(20, "Logo.png"));
  const localized =
    "https://upload.wikimedia.org/wikipedia/de/thumb/1/1b/Logo.svg/langde-90px-Logo.svg.png";
  assert.match(sportsBadgeSources(localized, 20)[0], /\/langde-60px-Logo\.svg\.png$/);
  const original = "https://upload.wikimedia.org/wikipedia/commons/1/1b/Logo.svg";
  assert.deepEqual(sportsBadgeSources(original, 20), [original]);
});

test("TheSportsDB badges use the small preview and keep the original as second try", () => {
  assert.deepEqual(sportsBadgeSources(DB, 20), [`${DB}/tiny`, DB]);
  assert.deepEqual(sportsBadgeSources(DB, 48), [`${DB}/small`, DB]);
  assert.deepEqual(sportsBadgeSources(`${DB}/small`, 20), [`${DB}/small`]);
  assert.deepEqual(sportsBadgeSources("http://unsicher.test/x.png", 20), []);
  assert.deepEqual(sportsBadgeSources(null, 20), []);
});

test("club names match across spellings, but an ambiguous short name stays without a crest", () => {
  const index = createBadgeIndex();
  index.add(["Bayern Munich", "FC Bayern München", "FCB"], "bayern");
  index.add(["FC Köln", "1. FC Köln"], "koeln");
  index.add(["AC Milan", "Milan"], "milan");
  index.add(["Inter Milan", "Internazionale"], "inter");
  assert.equal(index.find("FC Bayern München"), "bayern");
  assert.equal(index.find("Bayern München"), "bayern");
  assert.equal(index.find("FC Bayern München II"), "bayern", "zweite Mannschaft, gleiches Wappen");
  assert.equal(index.find("1. FC Köln"), "koeln");
  assert.equal(index.find("Viktoria Köln"), undefined);
  assert.equal(index.find("AC Milan"), "milan");
  assert.equal(index.find("Inter Milan"), "inter");
  assert.equal(index.find("Mailand"), undefined);
  index.add(["SC Paris"], "a");
  index.add(["Paris FC"], "b");
  assert.equal(index.find("Paris FC"), "b");
  assert.equal(index.find("AS Paris"), undefined);
});

test("team lists are read defensively", () => {
  assert.deepEqual(
    parseSportsDbTeams(
      teamList(
        ["Bayern Munich", "FC Bayern München, FCB", DB],
        ["Ohne Bild", "", null],
        ["Unsicher", "", "http://unsicher.test/x.png"],
      ),
    ),
    [{ names: ["Bayern Munich", "FC Bayern München", "FCB"], badge: DB }],
  );
  for (const wrong of [null, undefined, [], { teams: null }, { teams: [null, {}] }])
    assert.deepEqual(parseSportsDbTeams(wrong), []);
});

test("a missing crest comes from another competition before any list is requested", () => {
  rememberSportsTeams("ucl", [{ name: "FC Bayern München", icon: null }], none);
  assert.equal(findSportsBadge("FC Bayern München", null, 20), null);
  rememberSportsTeams("bl1", [{ name: "FC Bayern München", icon: "https://a.test/b.png" }], none);
  assert.equal(findSportsBadge("FC Bayern München", null, 20), "https://a.test/b.png");
});

test("broken crests fall back step by step and get a new chance after a reload", async () => {
  let calls: string[] = [];
  rememberSportsTeams(
    "bl1",
    [{ name: "SC Freiburg", icon: "https://a.test/f.png" }],
    async (id) => {
      calls.push(id);
      return teamList(["Freiburg", "SC Freiburg", DB]);
    },
  );
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), "https://a.test/f.png");
  reportBrokenBadge("https://a.test/f.png");
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), null);
  await Promise.all([requestSportsBadge("SC Freiburg"), requestSportsBadge("SC Freiburg")]);
  assert.deepEqual(calls, ["bl1"], "jede Vereinsliste wird nur einmal abgefragt");
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), `${DB}/tiny`);
  reportBrokenBadge(`${DB}/tiny`);
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), DB);
  reportBrokenBadge(DB);
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), null);
  retrySportsBadges();
  assert.equal(findSportsBadge("SC Freiburg", "https://a.test/f.png", 20), "https://a.test/f.png");
  calls = [];
  // Unbekannte Vereine lösen keine Abfrage aus.
  await requestSportsBadge("Unbekannt");
  assert.deepEqual(calls, []);
});

test("team lists belong to real competitions and are only fetched when a crest is missing", async () => {
  const ids = sportsCompetitions().map((entry) => entry.id);
  for (const id of ["bl1", "bl2", "dfb", "pl", "ucl", "uel", "laliga", "seriea", "ligue1"]) {
    assert.ok(ids.includes(id), id);
    assert.match(sportsTeamListPath(id)!, /^search_all_teams\.php\?l=[^ ]+$/);
  }
  assert.equal(sportsTeamListPath("nationalelf"), undefined);

  resetSportsStore();
  const requests: string[] = [];
  const sourceRequests: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string) => {
    requests.push(input);
    assert.match(input, /^https:\/\/api\.openligadb\.de\//);
    return new Response(
      JSON.stringify([
        {
          matchID: 1,
          matchDateTimeUTC: "2026-12-20T14:30:00Z",
          team1: { teamName: "FC Bayern München" },
          team2: { teamName: "SC Freiburg", teamIconUrl: "http://a.test/f.png" },
        },
      ]),
    );
  }) as typeof fetch;
  setSportsDbTransportForTests(async (path) => {
    sourceRequests.push(path);
    return teamList(["Bayern Munich", "FC Bayern München", DB]);
  });
  try {
    await loadSportsMatches("bl1");
    assert.equal(requests.length, 1);
    assert.deepEqual(sourceRequests, [], "kein unnötiger Vereinslistenabruf");
    assert.equal(findSportsBadge("SC Freiburg", null, 20), "https://a.test/f.png");
    await requestSportsBadge("FC Bayern München");
    assert.deepEqual(sourceRequests, ["search_all_teams.php?l=German%20Bundesliga"]);
    assert.equal(requests.length, 1, "TheSportsDB nie direkt im Browser abrufen");
    assert.equal(findSportsBadge("FC Bayern München", null, 48), `${DB}/small`);
  } finally {
    globalThis.fetch = original;
    setSportsDbTransportForTests();
    resetSportsStore();
  }
});
