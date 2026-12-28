import assert from "node:assert/strict";
import { test } from "node:test";

process.env.TZ = "Europe/Berlin";

const {
  currentSportsRound,
  groupSportsDays,
  isSportsDay,
  matchesOnSportsDay,
  needsSportsRefresh,
  neighbourSportsDays,
  shiftSportsDay,
  sportsDayKey,
  sportsDayLabel,
  sportsMatchState,
  sportsMeetings,
  sportsNextMatch,
  sportsRounds,
  sportsTeamForm,
} = await import("../src/lib/sports-days");

type Match = Parameters<typeof sportsMatchState>[0] & { dataset: string; datasetLabel: string };
let id = 1;
const match = (kickOffUtc: string | null, extra: Partial<Match> = {}): Match => ({
  id: id++,
  home: "A",
  away: "B",
  kickOffUtc,
  finished: false,
  homeGoals: null,
  awayGoals: null,
  groupName: "",
  groupOrder: 0,
  dataset: "bl1",
  datasetLabel: "Bundesliga",
  ...extra,
});
const result = (kickOffUtc: string, home: string, away: string, goals: [number, number]) =>
  match(kickOffUtc, { home, away, finished: true, homeGoals: goals[0], awayGoals: goals[1] });

test("days follow the device calendar, across midnight, month ends and clock changes", () => {
  assert.equal(sportsDayKey("2026-12-31T23:30:00Z"), "2027-01-01");
  assert.equal(sportsDayKey("2026-12-31T22:30:00Z"), "2026-12-31");
  assert.equal(sportsDayKey(null), null);
  assert.equal(sportsDayKey("2026-12-31"), null, "ohne Uhrzeit wird kein Tag geraten");
  assert.equal(shiftSportsDay("2027-03-27", 1), "2027-03-28");
  assert.equal(shiftSportsDay("2027-03-28", 1), "2027-03-29");
  assert.equal(shiftSportsDay("2026-12-31", 1), "2027-01-01");
  for (const wrong of ["2026-02-30", "2026-13-01", "heute", "", null, 20261228])
    assert.equal(isSportsDay(wrong), false);
  assert.equal(isSportsDay("2028-02-29"), true);
});

test("day labels are short, German and only name the year when it differs", () => {
  const today = "2026-12-28";
  assert.equal(sportsDayLabel(today, today), "Heute");
  assert.equal(sportsDayLabel("2026-12-27", today), "Gestern");
  assert.equal(sportsDayLabel("2026-12-29", today), "Morgen");
  assert.equal(sportsDayLabel("2026-12-26", today), "Sa 26. Dez.");
  assert.equal(sportsDayLabel("2026-12-26", today, true), "Samstag, 26. Dezember");
  assert.match(sportsDayLabel("2027-01-08", today), /2027$/);
});

test("an empty day offers the closest days that really have fixtures", () => {
  const matches = [
    match("2026-12-20T14:30:00Z"),
    match("2026-12-18T19:30:00Z"),
    match("2027-01-08T19:30:00Z"),
    match("2027-01-09T14:30:00Z"),
    match(null),
  ];
  assert.deepEqual(matchesOnSportsDay(matches, "2026-12-28"), []);
  assert.deepEqual(neighbourSportsDays(matches, "2026-12-28"), {
    before: "2026-12-20",
    after: "2027-01-08",
  });
  assert.deepEqual(neighbourSportsDays([], "2026-12-28"), { before: null, after: null });
});

test("a match is only live when the source says so, and never carries an invented minute", () => {
  const kickOff = "2026-12-28T14:30:00Z";
  const now = Date.parse("2026-12-28T15:20:00Z");
  const open = sportsMatchState(match(kickOff), now);
  assert.equal(open.tone, "open");
  assert.match(open.hint ?? "", /Status nicht bestätigt/);
  assert.deepEqual(sportsMatchState(match(kickOff, { status: "2H" }), now), {
    tone: "live",
    short: "2. HZ",
    long: "2. Halbzeit",
  });
  assert.equal(sportsMatchState(match(kickOff, { finished: true }), now).short, "Ende");
  assert.equal(
    sportsMatchState(match(kickOff, { finished: true, status: "AET" }), now).short,
    "n. V.",
  );
  assert.equal(sportsMatchState(match(kickOff, { status: "Postponed" }), now).long, "Verschoben");
  assert.equal(sportsMatchState(match("2026-12-29T14:30:00Z"), now).tone, "planned");
  for (const status of ["1H", "HT", "2H", "ET", "P"])
    assert.doesNotMatch(sportsMatchState(match(kickOff, { status }), now).short, /\d['′]/);
});

test("refreshing is limited to the hours around an undecided kickoff", () => {
  const kickOff = "2026-12-28T14:30:00Z";
  const at = (time: string) => Date.parse(`2026-12-28T${time}:00Z`);
  assert.equal(needsSportsRefresh(match(kickOff), at("12:00")), false);
  assert.equal(needsSportsRefresh(match(kickOff), at("14:20")), true);
  assert.equal(needsSportsRefresh(match(kickOff), at("16:00")), true);
  assert.equal(needsSportsRefresh(match(kickOff), at("19:00")), false);
  assert.equal(needsSportsRefresh(match(kickOff, { finished: true }), at("16:00")), false);
  assert.equal(needsSportsRefresh(match(null), at("16:00")), false);
});

test("form uses the last five reported results before the match, oldest first", () => {
  const matches = [
    result("2026-12-20T14:30:00Z", "A", "C", [2, 1]),
    result("2026-08-01T14:30:00Z", "A", "Alt", [9, 0]),
    result("2026-11-01T14:30:00Z", "D", "A", [1, 1]),
    result("2026-11-08T14:30:00Z", "E", "A", [3, 0]),
    result("2026-11-15T14:30:00Z", "F", "A", [0, 2]),
    result("2026-11-22T14:30:00Z", "A", "G", [0, 1]),
    match("2026-12-06T14:30:00Z", { home: "A", away: "H", finished: true }),
    match("2027-01-09T14:30:00Z", { home: "A", away: "I" }),
  ];
  const form = sportsTeamForm(matches, "A");
  assert.equal(form.map((entry) => entry.result).join(""), "UNSNS");
  assert.equal(form.at(-1)?.opponent, "C");
  assert.equal(form.at(0)?.opponent, "D");
  // Vor dem Spiel gegen C zählt dieses Spiel selbst nicht mit.
  assert.equal(
    sportsTeamForm(matches, "A", matches[0])
      .map((entry) => entry.result)
      .join(""),
    "SUNSN",
  );
  assert.equal(sportsNextMatch(matches, "A", Date.parse("2026-12-28T12:00:00Z"))?.away, "I");
  assert.equal(sportsNextMatch(matches, "Z", 0), undefined);
});

test("direct comparison only lists finished meetings of the same two teams", () => {
  const first = result("2026-09-01T14:30:00Z", "B", "A", [0, 0]);
  const second = match("2027-02-01T14:30:00Z", { home: "A", away: "B" });
  const other = result("2026-09-08T14:30:00Z", "A", "C", [1, 0]);
  assert.deepEqual(sportsMeetings([first, second, other], second), [first]);
  assert.deepEqual(sportsMeetings([first, second, other], first), []);
});

test("matchdays stay in league order and open at the one closest to now", () => {
  const matches = [
    match("2026-12-20T14:30:00Z", { groupOrder: 15, groupName: "15. Spieltag" }),
    match("2027-01-09T14:30:00Z", { groupOrder: 16, groupName: "16. Spieltag" }),
    // Nachholspiel: gehört weiter zum 14. Spieltag.
    match("2027-01-20T19:30:00Z", { groupOrder: 14, groupName: "14. Spieltag" }),
    match("2026-12-12T14:30:00Z", { groupOrder: 14, groupName: "14. Spieltag" }),
  ];
  const rounds = sportsRounds(matches);
  assert.deepEqual(
    rounds.map((round) => [round.label, round.matches.length]),
    [
      ["14. Spieltag", 2],
      ["15. Spieltag", 1],
      ["16. Spieltag", 1],
    ],
  );
  assert.equal(currentSportsRound(rounds, Date.parse("2026-12-21T12:00:00Z")), 1);
  assert.equal(currentSportsRound(rounds, Date.parse("2027-01-08T12:00:00Z")), 2);
  assert.equal(currentSportsRound([]), 0);
});

test("without rounds from the source, matches are split into results and fixtures", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const past = match("2026-12-27T17:00:00Z");
  const next = match("2026-12-29T17:00:00Z");
  assert.deepEqual(
    sportsRounds([past, next], now).map((round) => round.label),
    ["Letzte Ergebnisse", "Nächste Spiele"],
  );
  assert.deepEqual(
    sportsRounds([next], now).map((round) => round.label),
    ["Nächste Spiele"],
  );
  assert.deepEqual(sportsRounds([], now), []);
});

test("matches are grouped by day with undated ones last", () => {
  const groups = groupSportsDays([
    match(null),
    match("2026-12-20T14:30:00Z"),
    match("2026-12-19T19:30:00Z"),
    match("2026-12-20T16:30:00Z"),
  ]);
  assert.deepEqual(
    groups.map((group) => [group.day, group.matches.length]),
    [
      ["2026-12-19", 1],
      ["2026-12-20", 2],
      [null, 1],
    ],
  );
});
