import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const route = readFileSync(
  new URL("../src/routes/_authenticated/leaderboard.tsx", import.meta.url),
  "utf8",
);

test("rankings retain both scopes, all metrics, and the personal jump around one ranked list", () => {
  assert.match(route, /role="group" aria-label="Teilnehmende"/);
  assert.match(route, /role="group" aria-label="Wertung"/);
  assert.match(route, /active=\{scope === "global"\}/);
  assert.match(route, /active=\{scope === "friends"\}/);
  assert.match(route, /Object\.keys\(METRIC_LABEL\)/);
  assert.match(route, /href="#social-my-rank"/);
  assert.match(route, /id=\{isMe \? "social-my-rank" : undefined\}/);
  assert.match(route, /<details className="alo-rank-podium">/);
});
test("guest, loading, read error and genuine empty results are distinct", () => {
  assert.match(route, /result\?\.key === requestKey \? result : null/);
  assert.match(route, /if \(current\) setResult\(\{/);
  assert.match(route, /Rangliste nicht verfügbar/);
  assert.match(route, /Öffne Alo als Gast oder melde dich an/);
  assert.match(route, /!loading && selected && !selected\.error && rows\.length === 0/);
});

test("Battle-Liga shares compact ranking and keeps rivalry and last match links", () => {
  const league = readFileSync(
    new URL("../src/routes/_authenticated/battle-league.tsx", import.meta.url),
    "utf8",
  );
  assert.match(league, /import "@\/alo-rank-compact.css"/);
  assert.match(league, /<details id="social-rivals"/);
  assert.match(league, /<details id="social-rounds"/);
  assert.match(league, /to="\/battle"/);
  assert.match(league, /Rangliste wird geladen/);
  assert.match(league, /Battle-Liga nicht verfügbar/);
  assert.match(league, /<h1 id="alo-battle-league-title">Battle-Liga<\/h1>/);
});
