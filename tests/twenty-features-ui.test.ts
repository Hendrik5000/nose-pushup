import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Alo 1.212/1.213/1.214/1.216/1.217/1.230/1.231: PersonalExtrasPanel ist in health.tsx an beiden Layout-Stellen eingebunden", () => {
  const health = read("src/routes/_authenticated/health.tsx");
  assert.match(
    health,
    /import \{ PersonalExtrasPanel \} from "@\/components\/health\/PersonalExtrasPanel";/,
  );
  assert.equal((health.match(/<PersonalExtrasPanel \/>/g) ?? []).length, 2);
  const panel = read("src/components/health/PersonalExtrasPanel.tsx");
  for (const key of ["sleep-log", "habits", "weight-goal", "rep-tests"]) {
    assert.ok(panel.includes(`"${key}"`), `Panel nutzt alo-local-Key ${key}`);
  }
  assert.match(panel, /role="status"/);
  assert.match(panel, /aria-pressed/);
});

test("Alo 1.215: Übungen filtern nach echten Favoriten und bleiben bei leeren Favoriten ehrlich", () => {
  const src = read("src/components/training/ExerciseLibrary.tsx");
  assert.match(
    src,
    /import \{ getFavoriteExercises, toggleFavoriteExercise \} from "@\/lib\/extra-features";/,
  );
  assert.match(src, /useState\(getFavoriteExercises\)/);
  assert.match(src, /setFavorites\(toggleFavoriteExercise\(exercise\.id\)\)/);
  assert.match(src, /aria-pressed=\{favoritesOnly\}/);
  assert.match(src, /aria-pressed=\{favorite\}/);
  assert.match(src, /Nur Favoriten/);
  assert.match(src, /Noch keine Favoriten markiert/);
  assert.equal((src.match(/aria-label="Übungen durchsuchen"/g) ?? []).length, 1);
});

test("Alo 1.218 + 1.219: AloBrowser nutzt die Browser-Extras-Bibliothek gerätelokal", () => {
  const src = read("src/components/browser/AloBrowser.tsx");
  assert.match(src, /from "@\/lib\/browser-extras"/);
  assert.match(src, /addBookmark/);
  assert.match(src, /addToReadingList/);
  assert.match(src, /aria-label="Als Favorit speichern"/);
  assert.match(src, /Zur Leseliste hinzufügen/);
  const library = read("src/components/browser/BrowserLibrary.tsx");
  // Alo 1.241: leere Listen nutzen jetzt den ehrlichen AloEmptyState.
  assert.match(
    library,
    /browserExtras\.bookmarks\.length === 0 \? \(\s*<AloEmptyState\s+illustration="bookmarks"/,
  );
  assert.match(
    library,
    /browserExtras\.readingList\.length === 0 \? \(\s*<AloEmptyState\s+illustration="reading-list"/,
  );
});

test("Alo 1.220 + 1.221: Marketplace zählt echte Öffnungen und führt eine Merkliste", () => {
  const src = read("src/components/marketplace/MarketplaceAppCatalog.tsx");
  assert.match(
    src,
    /countAppOpen\(\s*readEngagement\("marketplace-extras", userId\),\s*pluginId,?\s*\)/,
  );
  assert.match(src, /onClick=\{\(\) => openInstalled\(selected\.id\)\}/);
  assert.match(src, /onClick=\{\(\) => openInstalled\(plugin\.id\)\}/);
  assert.match(src, /aria-pressed=\{isOnWatchlist\(mpExtras, selected\.id\)\}/);
  assert.match(
    src,
    /<details ref=\{watchlistSummary\}[^>]*>\s*<AloDisclosureSummary title="Merkliste"/,
  );
  assert.match(src, /aria-label="Gemerkte Apps"/);
  assert.match(
    src,
    /watchlistPlugins\.map\(\(plugin\) => ListRow\(\{ plugin, inWatchlist: true \}\)\)/,
  );
  assert.match(src, /readEngagement\("marketplace-extras", userId\)/);
  assert.match(src, /formatOpenCount\(mpExtras, selected\.id\)/);
});

test("Alo 1.222 + 1.223: Games zählt Sessions nur beim echten Ladeerfolg und zeigt ehrliche Labels", () => {
  const src = read("src/routes/_authenticated/games.tsx");
  assert.match(src, /startGameSession/);
  assert.match(src, /formatLastPlayed\(gameExtras, entry\.game\)/);
  assert.match(src, /formatSessionCount\(gameExtras, entry\.game\)/);
  assert.match(src, /if \(!selectedGame \|\| !currentDocument \|\| !currentLoad\)/);
});

test("Alo 1.224 + 1.225: Backup-Export/Import in den Einstellungen, nur alo-local-Daten", () => {
  const panel = read("src/components/settings/LocalDataPanel.tsx");
  assert.match(panel, /exportLocalData\(\)/);
  assert.match(panel, /importLocalData\(JSON\.parse\(text\)\)/);
  assert.match(panel, /alo-backup-/);
  assert.match(panel, /nicht enthalten/);
  const impl = read("src/routes/_authenticated/profile-page-impl.tsx");
  assert.match(impl, /case "alo-lokal":/);
  assert.match(impl, /<LocalDataPanel \/>/);
});

test("Alo 1.226 + 1.227: A11y-Präferenzen werden angewendet, persistiert und per CSS ausgewertet", () => {
  const panel = read("src/components/settings/LocalDataPanel.tsx");
  assert.match(panel, /applyA11yPrefsToDocument\(a11y, document\)/);
  assert.match(panel, /writeLocal\("a11y-prefs", next\)/);
  assert.match(panel, /aria-pressed=\{a11y\.textScale === option\}/);
  assert.match(panel, /aria-pressed=\{a11y\.motion === option\}/);
  const root = read("src/routes/__root.tsx");
  assert.match(root, /normalizeA11yPrefs\([\s\S]*?readLocal\("a11y-prefs"/);
  assert.match(root, /applyA11yPrefsToDocument\([\s\S]*?document\)/);
  const css = read("src/styles.css");
  assert.match(css, /html\[data-alo-text-scale="gross"\]/);
  assert.match(css, /font-size: 112\.5%/);
  assert.match(css, /html\[data-alo-text-scale="xxl"\]/);
  assert.match(css, /font-size: 125%/);
  assert.match(css, /html\[data-alo-motion="reduced"\]/);
});

test("Alo 1.228: Öffnungs-Zähler läuft nur in der authentifizierten Route und kennt getrackte Apps", () => {
  const root = read("src/routes/__root.tsx");
  assert.doesNotMatch(root, /writeLocal\("usage"/);
  const authRoute = read("src/routes/_authenticated/route.tsx");
  assert.match(authRoute, /recordAccountAppVisit\(lastUsageVisit.current, user.id, pathname\)/);
  const tracker = read("src/lib/account-app-usage.ts");
  assert.match(tracker, /getAloOwner\(\) !== expectedOwner/);
  assert.match(tracker, /writeLocal\("usage", trackAppOpen\(current, app\)/);
  const lib = read("src/lib/alo-preferences.ts");
  assert.match(lib, /export function trackedAppForPath/);
  assert.match(lib, /export function topApps/);
  const panel = read("src/components/settings/LocalDataPanel.tsx");
  assert.match(panel, /topApps\(usage, 5\)/);
  assert.match(panel, /Noch keine Öffnungen gezählt\./);
});

test("Alo 1.229: Fokus-Modus-Karte ist im Alo-Workspace verdrahtet", () => {
  const card = read("src/components/alo/FocusModeCard.tsx");
  assert.match(card, /startFocus\(Date.now\(\), options\)/);
  assert.match(
    card,
    /!sameAccount \|\| ownerEpoch !== getAloOwnerEpoch\(\) \|\| !writeLocal\("focus", next\)/,
  );
  assert.match(card, /onClick=\{start\}/);
  assert.match(card, /writeLocal\("focus", next\)/);
  assert.match(card, /role="timer"/);
  assert.match(card, /Fokus-Zeit ist um\./);
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  assert.match(workspace, /import \{ FocusModeCard \} from "@\/components\/alo\/FocusModeCard";/);
  assert.match(
    workspace,
    /<FocusModeCard onFilterChange=\{setFocusFiltered\} onNavigate=\{onNavigate\} \/>/,
  );
});

test("Einstellungen: neue Kategorie alo-lokal ist vollständig registriert", () => {
  const settings = read("src/lib/profile-settings.ts");
  assert.match(settings, /id: "alo-lokal"/);
  assert.match(settings, /Meine Alo-Daten/);
  const row = read("src/components/settings/SettingsCategoryRow.tsx");
  assert.match(row, /"alo-lokal": Database/);
  const hub = read("tests/settings-hub.test.ts");
  assert.match(hub, /'case "alo-lokal":'/);
  assert.match(hub, /PROFILE_SETTINGS_CATEGORIES\.length, 12/);
});
