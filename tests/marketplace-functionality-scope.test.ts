import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeMarketplaceFunctionality } from "../src/lib/marketplace-runtime";

const describe = (...types: string[]) =>
  describeMarketplaceFunctionality({ blocks: types.map((type) => ({ type })) });

test("mixed personal apps disclose every function, local history and explicit host access", () => {
  const result = describe(
    "memory-game",
    "calculator",
    "timer",
    "entry-log",
    "checklist",
    "stats",
    "action",
  );
  assert.equal(result.label, "Individuelle Alo-App");
  for (const text of [
    "Spielrunde",
    "Rechner-Eingaben",
    "Countdown",
    "30 Einträge",
    "Abhakstände",
    "feste Werte",
    "1 verknüpfte Alo-Ziele",
    "Freigaben",
    "Keine eigenen Live-Datenquellen",
    "Keine Konto- oder Gerätesynchronisierung",
  ])
    assert.ok(result.detail.includes(text), text);
  assert.doesNotMatch(result.detail, /Keine Netzwerk- oder/);
});

test("pure games, calculators, timer and logs keep individual labels; empty static content is not a shortcut", () => {
  assert.equal(describe("memory-game").label, "Individuelles Mini-Spiel");
  assert.equal(describe("calculator").label, "Interaktiver Rechner");
  assert.equal(describe("timer").label, "Persönlicher Timer");
  assert.equal(describe("entry-log").label, "Persönliches Eingabeprotokoll");
  assert.equal(describe("stats").label, "Deklarative Alo-App");
  assert.equal(describe("paragraph").label, "Feste Inhalte");
  assert.equal(describe("action").label, "Alo-Schnellzugriff");
  assert.equal(describeMarketplaceFunctionality({ game: {}, blocks: [] }).label, "Spielbares Quiz");
});

test("published viewer does not mislabel all non-action apps as quizzes and retains permission review", () => {
  const viewer = readFileSync(
    "src/components/marketplace/MarketplacePublishedAppViewer.tsx",
    "utf8",
  );
  assert.doesNotMatch(viewer, /Dieses Quiz benötigt/);
  assert.match(viewer, /Diese App benötigt keine zusätzlichen Alo-Berechtigungen/);
  assert.match(viewer, /Berechtigungen erneut prüfen/);
  assert.match(viewer, /Berechtigungen speichern und App öffnen/);
});

test("memory adapts grid density to readable card widths instead of fixed columns", () => {
  const view = readFileSync("src/components/marketplace/MarketplaceArcadeGames.tsx", "utf8");
  assert.match(view, /repeat\(auto-fit, minmax\(min\(100%, 96px\), 1fr\)\)/);
  assert.match(view, /minHeight: 72/);
  assert.match(view, /overflowWrap: "anywhere"/);
});
