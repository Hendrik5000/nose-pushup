import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Die News-Karte liest ausschließlich echte Postfach-Items und beschreibt sie wie das Postfach", () => {
  const card = read("src/components/DashboardNewsCard.tsx");
  // Echte Datenquelle: dieselbe Tabelle wie das Postfach, eigene user_id
  assert.match(card, /from\("postfach_items"\)/);
  assert.match(card, /\.eq\("user_id", userId\)/);
  assert.match(card, /\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(card, /\.limit\(NEWS_LIMIT\)/);
  // Dieselben ehrlichen Parser/Beschreibungen wie die Postfach-Seite
  assert.match(
    card,
    /import \{[\s\S]*?describePostfachItem[\s\S]*?isExpired[\s\S]*?isUnread[\s\S]*?parsePostfachItems[\s\S]*?\} from "@\/lib\/friends\/postfach"/,
  );
  // Ehrliche Zustände statt erfundener Schlagzeilen
  assert.match(card, /Postfach gerade nicht erreichbar/);
  assert.match(card, /Keine offenen Nachrichten\./);
  assert.match(card, /alles gelesen/);
  // Ungelesen-Markierung + Klickweg ins echte Postfach
  assert.match(card, /aria-label="ungelesen"/);
  assert.match(card, /to="\/postfach"/);
});

test("Der positive Ungelesen-Zähler ist ein Theme-Token-Pill; null bleibt neutral", () => {
  const card = read("src/components/DashboardNewsCard.tsx");
  const counter = card.match(/unread > 0 \? \(([\s\S]*?)\) : \(([\s\S]*?)\)/);
  assert.ok(counter, "positive und neutrale Zählerzustände bleiben getrennt");
  assert.match(
    counter[1],
    /inline-flex min-h-6 items-center rounded-full bg-primary px-2 py-1 text-xs font-semibold tabular-nums text-primary-foreground/,
  );
  assert.match(counter[1], /\{unread\} neu/);
  assert.doesNotMatch(counter[2], /bg-primary|text-primary-foreground/);
  assert.match(counter[2], /text-muted-foreground/);
  assert.match(counter[2], /alles gelesen/);
});

test("Die Spiele-Karte listet alle registrierten Alo-Spiele und öffnet sie über die echte Route", () => {
  const card = read("src/components/DashboardGamesCard.tsx");
  // Eine Quelle der Wahrheit: die zentrale Spiele-Liste (alle PrivateGameIds)
  assert.match(card, /import \{ ALO_GAMES \} from "@\/lib\/games-catalog"/);
  assert.match(card, /ALO_GAMES\.map\(\(entry\)/);
  assert.match(card, /search: \{ game: entry\.game \}/);
  assert.doesNotMatch(card, /MARKETPLACE_CATALOG/);
  // Öffnung über die registrierte Spiele-Route
  assert.match(card, /to: "\/games"/);
  // Nebenwege zur echten Bibliothek und zum Marketplace
  assert.match(card, /to="\/games"/);
  assert.match(card, /to="\/marketplace"/);
  // Ehrliche Spielanzahl statt fester Zahl
  assert.match(card, /\{ALO_GAMES\.length\} Alo-Spiele/);
});

test("Die zentrale Spiele-Liste enthält genau die registrierten PrivateGameIds", () => {
  const catalog = read("src/lib/games-catalog.ts");
  const policy = read("src/lib/private-game-policy.ts");
  const gameIds = [...catalog.matchAll(/game: "([a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(gameIds.length >= 5, `zu wenige Spiele: ${gameIds.join(", ")}`);
  for (const gameId of gameIds) {
    assert.match(
      policy,
      new RegExp(`"${gameId}"`),
      `${gameId} muss in PRIVATE_GAME_IDS registriert sein`,
    );
  }
  // Die /games-Route validiert genau diese IDs (zod enum über PRIVATE_GAME_IDS)
  const gamesRoute = read("src/routes/_authenticated/games.tsx");
  assert.match(gamesRoute, /game: z\.enum\(PRIVATE_GAME_IDS\)\.optional\(\)/);
  assert.match(gamesRoute, /ALO_GAMES/);
  // Neonhain City Drive ist Teil der zentralen Liste (direkt vom Widget startbar)
  assert.match(catalog, /neonhain-city-drive/);
});

test("Beide Widgets sind im Katalog, im Dashboard und im Layout-Pin verdrahtet", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /id: "news"/);
  assert.match(layout, /News & Aktivität/);
  assert.match(layout, /echte Postfach-Ereignisse/);
  assert.match(layout, /id: "games"/);
  assert.match(layout, /Echte Alo-Spiele aus dem Marketplace/);
  const dashboard = read("src/components/TrainingDashboard.tsx");
  assert.match(dashboard, /import \{ DashboardNewsCard \} from "@\/components\/DashboardNewsCard"/);
  assert.match(
    dashboard,
    /import \{ DashboardGamesCard \} from "@\/components\/DashboardGamesCard"/,
  );
  assert.match(dashboard, /case "news":/);
  assert.match(dashboard, /<DashboardNewsCard userId=\{userId\} \/>/);
  assert.match(dashboard, /case "games":/);
  assert.match(dashboard, /<DashboardGamesCard \/>/);
  const layoutTest = read("tests/dashboard-layout.test.ts");
  assert.match(layoutTest, /"news",/);
  assert.match(layoutTest, /"games",/);
});
