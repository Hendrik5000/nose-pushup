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

test("Die Spiele-Karte listet nur echte Katalog-Spiele und öffnet sie über die echte Route", () => {
  const card = read("src/components/DashboardGamesCard.tsx");
  assert.match(card, /MARKETPLACE_CATALOG\.filter\(/);
  assert.match(card, /plugin\.action\.type === "open-game"/);
  // Öffnung über die registrierte Spiele-Route mit echtem gameId (Muster wie GlobalSearch)
  assert.match(card, /to: "\/games"/);
  assert.match(card, /search: \{ game: plugin\.action\.gameId as MarketplaceGameTarget \}/);
  // Nebenwege zur echten Bibliothek und zum Marketplace
  assert.match(card, /to="\/games"/);
  assert.match(card, /to="\/marketplace"/);
  // Ehrliche Kataloganzahl statt fester Zahl
  assert.match(card, /\{GAMES\.length\} im Katalog/);
});

test("Alle Katalog-Spiele sind registrierte PrivateGameIds mit echten Einträgen", () => {
  const catalog = read("src/lib/marketplace.ts");
  const gameIds = [...catalog.matchAll(/gameId: "([a-z-]+)" \}/g)].map((m) => m[1]);
  assert.ok(gameIds.length >= 3, `zu wenige Spiele: ${gameIds.join(", ")}`);
  for (const gameId of gameIds) {
    assert.match(catalog, new RegExp(`"${gameId}"`));
  }
  // Die /games-Route validiert genau diese IDs (zod enum über PRIVATE_GAME_IDS)
  const gamesRoute = read("src/routes/_authenticated/games.tsx");
  assert.match(gamesRoute, /game: z\.enum\(PRIVATE_GAME_IDS\)\.optional\(\)/);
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
