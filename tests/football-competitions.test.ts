import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FOOTBALL_OPENLIGADB_COMPETITIONS,
  footballCompetitionById,
  footballCompetitionMatchPath,
  footballCompetitionTablePath,
  footballTableZone,
  footballTableZoneLabel,
  formatFootballScorer,
  parseFootballMatches,
} from "../src/lib/football";

test("the OpenLigaDB competition catalog only lists verified keyless datasets", () => {
  assert.deepEqual(
    FOOTBALL_OPENLIGADB_COMPETITIONS.map((entry) => entry.id),
    ["bl1", "bl2", "bl3", "dfb", "ucl", "uel", "uecl", "pl", "nationalelf"],
  );
  const bl1 = footballCompetitionById("bl1");
  assert.equal(bl1?.datasets[0].shortcut, "bl1");
  assert.equal(bl1?.datasets[0].season, "auto");
  assert.equal(bl1?.hasTable, true);
  assert.equal(bl1?.maxMatchday, 34);
  const dfb = footballCompetitionById("dfb");
  assert.equal(dfb?.hasTable, false);
  assert.equal(dfb?.maxMatchday, null);
  const ucl = footballCompetitionById("ucl");
  assert.equal(ucl?.maxMatchday, 8);
  const uel = footballCompetitionById("uel");
  assert.equal(uel?.datasets[0].shortcut, "uel2026");
  assert.equal(uel?.datasets[0].season, "auto");
  assert.equal(uel?.hasTable, true);
  assert.equal(uel?.maxMatchday, 8);
  const uecl = footballCompetitionById("uecl");
  assert.equal(uecl?.datasets[0].shortcut, "uecl2026");
  assert.equal(uecl?.hasTable, true);
  assert.equal(uecl?.maxMatchday, 8);
  const pl = footballCompetitionById("pl");
  assert.equal(pl?.datasets[0].shortcut, "pl");
  const national = footballCompetitionById("nationalelf");
  assert.deepEqual(
    national?.datasets.map((dataset) => dataset.shortcut),
    ["DFBN", "dfb-wm26", "nla"],
  );
  assert.deepEqual(
    national?.datasets.map((dataset) => dataset.season),
    [2026, 2025, 2026],
  );
});

test("competition paths target OpenLigaDB without season surprises", () => {
  assert.equal(footballCompetitionMatchPath("DFBN", 2026), "getmatchdata/DFBN/2026");
  assert.equal(footballCompetitionMatchPath("dfb-wm26", 2025), "getmatchdata/dfb-wm26/2025");
  assert.equal(footballCompetitionMatchPath("uel2026", 2026), "getmatchdata/uel2026/2026");
  assert.equal(footballCompetitionMatchPath("nla", 2026), "getmatchdata/nla/2026");
  assert.equal(footballCompetitionTablePath("ucl", 2026), "getbltable/ucl/2026");
  assert.equal(footballCompetitionTablePath("uel2026", 2026), "getbltable/uel2026/2026");
  assert.equal(footballCompetitionTablePath("uecl2026", 2026), "getbltable/uecl2026/2026");
  assert.equal(footballCompetitionTablePath("pl", 2026), "getbltable/pl/2026");
});

test("footballTableZone maps the usual competition zones honestly", () => {
  assert.equal(footballTableZone("bl1", 1), "cl");
  assert.equal(footballTableZone("bl1", 4), "cl");
  assert.equal(footballTableZone("bl1", 5), "el");
  assert.equal(footballTableZone("bl1", 16), "relegation");
  assert.equal(footballTableZone("bl1", 18), "down");
  assert.equal(footballTableZone("bl2", 1), "cl");
  assert.equal(footballTableZone("bl2", 18), "down");
  assert.equal(footballTableZone("ucl", 8), "cl");
  assert.equal(footballTableZone("ucl", 9), null);
  assert.equal(footballTableZone("uel", 1), "ko");
  assert.equal(footballTableZone("uel", 8), "ko");
  assert.equal(footballTableZone("uel", 9), null);
  assert.equal(footballTableZone("uecl", 4), "ko");
  assert.equal(footballTableZone("uecl", 24), null);
  assert.equal(footballTableZoneLabel("ko"), "Direkt für die K.o.-Runde (Top 8 der Ligaphase)");
  assert.equal(footballTableZone("pl", 18), "down");
  assert.equal(footballTableZone("pl", 17), null);
  assert.equal(footballTableZone("dfb", 1), null);
  assert.equal(footballTableZone("unknown", 1), null);
  assert.equal(footballTableZoneLabel("down"), "Abstiegsplatz");
  assert.equal(footballTableZoneLabel(null), "");
});

test("parseFootballMatches extracts scorers with own-goal and overtime honesty", () => {
  const matches = parseFootballMatches([
    {
      matchID: 85297,
      matchIsFinished: true,
      matchResults: [{ resultTypeID: 2, pointsTeam1: 5, pointsTeam2: 0 }],
      team1: { teamId: 139, teamName: "Deutschland" },
      team2: { teamId: 147, teamName: "Niederlande" },
      goals: [
        {
          goalGetterName: "D. Scherhant",
          matchMinute: 41,
          scoringTeamId: 139,
          isOwnGoal: false,
          isOvertime: false,
        },
        {
          goalGetterName: "F. Wirtz",
          matchMinute: 60,
          scoringTeamId: 139,
          isOwnGoal: false,
          isOvertime: false,
        },
        {
          goalGetterName: "Cody Gakpo",
          matchMinute: 56,
          scoringTeamId: 147,
          isOwnGoal: false,
          isOvertime: false,
        },
      ],
    },
    {
      matchID: 85292,
      matchIsFinished: true,
      matchResults: [{ resultTypeID: 2, pointsTeam1: 1, pointsTeam2: 1 }],
      team1: { teamId: 147, teamName: "Niederlande" },
      team2: { teamId: 139, teamName: "Deutschland" },
      goals: [
        {
          goalGetterName: "Cody Gakpo",
          matchMinute: 92,
          scoringTeamId: 147,
          isOwnGoal: false,
          isOvertime: true,
        },
      ],
    },
  ]);
  assert.equal(matches.length, 2);
  const germanyHome = matches[0];
  assert.deepEqual(
    germanyHome.scorers?.map((scorer) => [scorer.name, scorer.team]),
    [
      ["D. Scherhant", "home"],
      ["F. Wirtz", "home"],
      ["Cody Gakpo", "away"],
    ],
  );
  const gakpo = matches[1].scorers?.[0];
  assert.equal(gakpo?.team, "home");
  assert.equal(gakpo?.overtime, true);
  assert.equal(formatFootballScorer(gakpo!), "Cody Gakpo 92'. (n. V.)");
  const ownGoalMatch = parseFootballMatches([
    {
      matchID: 1,
      matchIsFinished: true,
      matchResults: [],
      team1: { teamId: 7, teamName: "A" },
      team2: { teamId: 9, teamName: "B" },
      goals: [
        {
          goalGetterName: "X. Yver",
          matchMinute: 12,
          scoringTeamId: 9,
          isOwnGoal: true,
          isOvertime: false,
        },
      ],
    },
  ]);
  assert.equal(formatFootballScorer(ownGoalMatch[0].scorers![0]), "X. Yver 12'. (Eigentor)");
});

test("the football route renders the Fotmob-like competition switcher and national view", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/football.tsx"), "utf8");
  assert.match(route, /FOOTBALL_OPENLIGADB_COMPETITIONS\.map/);
  assert.match(route, /aria-label="Wettbewerb w\u00e4hlen"/);
  assert.match(route, /aria-pressed=\{active\}/);
  assert.match(route, /formatFootballScorer/);
  assert.match(route, /nationalView/);
  assert.match(route, /grid-cols-\[1fr_auto_1fr\]/);
  assert.match(route, /FootballTable competition=\{competition\}/);
  assert.match(route, /footballTableZone\(competition\.id, row\.position\)/);
});

test("the lib keeps the global-search league names (La Liga, Serie A, Ligue 1 honestly absent from OpenLigaDB catalog)", () => {
  const root = process.cwd();
  const lib = readFileSync(resolve(root, "src/lib/football.ts"), "utf8");
  for (const league of ["Bundesliga", "Premier League", "La Liga", "Serie A", "Ligue 1"]) {
    assert.match(lib, new RegExp(league));
  }
  assert.match(lib, /keine keyless OpenLigaDB-Quelle mit QI 100/);
});
