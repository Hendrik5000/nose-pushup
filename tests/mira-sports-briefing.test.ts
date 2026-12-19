import assert from "node:assert/strict";
import test from "node:test";
import {
  MIRA_SPORTS_BRIEFING_SYSTEM,
  buildSportsBriefingContext,
  buildSportsBriefingPrompt,
  cleanSportsBriefingText,
  type SportsBriefingMatch,
  type SportsBriefingTableRow,
} from "../src/lib/mira-sports-briefing.ts";

const rows: SportsBriefingTableRow[] = [
  {
    position: 1,
    name: "FC Bayern",
    matches: 12,
    won: 9,
    draw: 2,
    lost: 1,
    goals: 33,
    opponentGoals: 12,
    points: 29,
  },
  {
    position: 2,
    name: "Bayer Leverkusen",
    matches: 12,
    won: 8,
    draw: 3,
    lost: 1,
    goals: 30,
    opponentGoals: 14,
    points: 27,
  },
];

const matches: SportsBriefingMatch[] = [
  {
    home: "FC Bayern",
    away: "SC Freiburg",
    kickOffUtc: "2026-11-21T14:30:00Z",
    finished: true,
    homeGoals: 3,
    awayGoals: 1,
  },
  {
    home: "1. FC Köln",
    away: "FC Bayern",
    kickOffUtc: "2026-11-28T14:30:00Z",
    finished: false,
    homeGoals: null,
    awayGoals: null,
  },
  {
    home: "Borussia Dortmund",
    away: "RB Leipzig",
    kickOffUtc: "2026-11-22T16:30:00Z",
    finished: true,
    homeGoals: 2,
    awayGoals: 2,
  },
];

test("System-Prompt verbietet Wett-Tipps, Quoten und medizinische Ratschläge", () => {
  assert.match(MIRA_SPORTS_BRIEFING_SYSTEM, /Wett/i);
  assert.match(MIRA_SPORTS_BRIEFING_SYSTEM, /Quote/);
  assert.match(MIRA_SPORTS_BRIEFING_SYSTEM, /medizinisch/i);
  assert.match(MIRA_SPORTS_BRIEFING_SYSTEM, /KEIN_FAZIT/);
  assert.match(MIRA_SPORTS_BRIEFING_SYSTEM, /erfinde/);
});

test("baut Kontext mit Liga, Tabelle, Ergebnissen und Ansetzungen", () => {
  const context = buildSportsBriefingContext({ leagueName: "Bundesliga", table: rows, matches });
  assert.ok(context);
  assert.match(context, /Liga: Bundesliga/);
  assert.match(context, /1\. FC Bayern/);
  assert.match(context, /29 Punkte/);
  assert.match(context, /Ergebnis: FC Bayern - SC Freiburg 3:1/);
  assert.match(context, /Ergebnis: Borussia Dortmund - RB Leipzig 2:2/);
  assert.match(context, /Ansetzung: 1\. FC Köln - FC Bayern/);
});

test("sortiert Ergebnisse neueste zuerst und Ansetzungen älteste zuerst", () => {
  const context = buildSportsBriefingContext({ leagueName: "L", table: [], matches });
  assert.ok(context);
  const freiburg = context.indexOf("SC Freiburg");
  const dortmund = context.indexOf("Borussia Dortmund");
  assert.ok(dortmund < freiburg);
  assert.ok(context.indexOf("Letzte Ergebnisse") < context.indexOf("Naechste Ansetzungen"));
  assert.ok(context.indexOf("Naechste Ansetzungen") < context.indexOf("1. FC Köln"));
});

test("gibt null zurück, wenn weder Tabelle noch Spiele vorliegen", () => {
  assert.equal(
    buildSportsBriefingContext({ leagueName: "Bundesliga", table: [], matches: [] }),
    null,
  );
  assert.equal(buildSportsBriefingContext({ leagueName: "  ", table: [], matches: [] }), null);
});

test("begrenzt Kontextlänge und entfernt gefährliche Zeichen", () => {
  const manyRows: SportsBriefingTableRow[] = Array.from({ length: 40 }, (_, index) => ({
    position: index + 1,
    name: "Verein " + (index + 1) + " <script>alert(1)</script>",
    matches: 12,
    won: 6,
    draw: 3,
    lost: 3,
    goals: 20,
    opponentGoals: 18,
    points: 21,
  }));
  const context = buildSportsBriefingContext({
    leagueName: "Liga",
    table: manyRows,
    matches: [],
  });
  assert.ok(context);
  assert.ok(context.length <= 2600, "Kontext zu lang: " + context.length);
  assert.ok(!context.includes("<") && !context.includes(">"));
});

test("Prompt enthält Ligename und Kontext", () => {
  const context = buildSportsBriefingContext({
    leagueName: "Bundesliga",
    table: rows,
    matches: [],
  });
  assert.ok(context);
  const prompt = buildSportsBriefingPrompt("Bundesliga", context);
  assert.match(prompt, /Bundesliga/);
  assert.match(prompt, /FC Bayern/);
  assert.match(prompt, /Fazit-Text/);
  assert.equal(buildSportsBriefingPrompt(null, context).includes('zur Liga "Liga"'), true);
});

test("cleanSportsBriefingText entfernt Zäune, Anführungszeichen und Fluchtwort", () => {
  assert.equal(cleanSportsBriefingText("KEIN_FAZIT"), null);
  assert.equal(cleanSportsBriefingText("kein_fazit"), null);
  assert.equal(cleanSportsBriefingText(null), null);
  assert.equal(cleanSportsBriefingText("   "), null);
  assert.equal(
    cleanSportsBriefingText("```\nBayern führt die Tabelle an.\n```"),
    "Bayern führt die Tabelle an.",
  );
  assert.equal(cleanSportsBriefingText('"Knappe Spitze."'), "Knappe Spitze.");
  const long = "a".repeat(2001);
  assert.equal(cleanSportsBriefingText(long), null);
});

test("selected match briefing uses only known match facts and preserves missing goals", async () => {
  const { buildMatchBriefingPrompt } = await import("../src/lib/mira-sports-briefing");
  const prompt = buildMatchBriefingPrompt("Testliga", {
    home: "Heimtest",
    away: "Gasttest",
    kickOffUtc: null,
    finished: true,
    homeGoals: null,
    awayGoals: null,
    halfTime: { home: 0, away: 0 },
    venue: "Teststadion",
    scorers: Array.from({ length: 18 }, (_, i) => ({
      name: "Testspieler " + i,
      minute: 5 + i,
      own: false,
      overtime: false,
      team: "home",
      scoreHome: null,
      scoreAway: null,
    })),
  });
  const facts = JSON.parse(prompt.split("\n").at(-1)!);
  assert.equal(facts.ergebnis, null);
  assert.deepEqual(facts.halbzeit, [0, 0]);
  assert.equal(facts.stadion, "Teststadion");
  assert.equal(facts.tore.length, 12);
});
