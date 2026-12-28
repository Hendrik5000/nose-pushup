import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/lib/tutorials.ts", "utf8");

test("Nexus tutorial documents the merged local scroll and supported embedded players", () => {
  const section = source.slice(source.indexOf('id: "nexus",'), source.indexOf('id: "health",'));
  assert.match(section, /id: "history-scroll"/);
  assert.match(section, /Neue Nachrichten ändern deine Leseposition nicht/);
  assert.match(section, /Neueste Nachrichten/);
  assert.match(section, /TikTok-, YouTube- oder Vimeo-Link/);
  assert.match(section, /Wiedergabe startet nicht automatisch/);
  assert.match(section, /Original-Link erreichbar/);
});

test("merged Sports and football are one app but both existing tutorial IDs remain", () => {
  const section = source.slice(source.indexOf('id: "sports",'), source.indexOf('id: "games",'));
  assert.match(section, /id: "sports",/);
  assert.match(section, /id: "football",/);
  assert.match(section, /Alo Sports · Fußball-Spieltage/);
  assert.match(section, /Dort findest du Tabelle, Form der Teams und alle Spieltage/);
  assert.match(section, /wenn die Datenquelle das meldet/);
  assert.doesNotMatch(section, /Die Fußball-App/);
});

test("games tutorial lists all five games without promising unsupported save behavior", () => {
  const section = source.slice(
    source.indexOf('id: "games",'),
    source.indexOf('id: "marketplace",'),
  );
  assert.match(section, /Fünf Alo-Spiele/);
  assert.match(section, /Grid Defense, Kupferkern, Neon Starfighter, Alo Schach und Neonhain/);
  assert.match(section, /id: "neonhain",/);
  assert.match(section, /hängt vom jeweiligen Spiel ab/);
  assert.doesNotMatch(section, /nur für die Sitzung/);
});
