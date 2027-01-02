import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

test("HomeAppMenuLayout renders an app action sidebar when provided (Alo 1.157)", () => {
  const root = process.cwd();
  const layout = readFileSync(resolve(root, "src/components/HomeAppMenuLayout.tsx"), "utf8");
  assert.match(layout, /sidebar\?: ReactNode/);
  assert.match(layout, /ariaLabel = "App-Aktionen"/);
  assert.match(layout, /aria-label=\{ariaLabel\}/);
  assert.match(layout, /export function HomeAppMenuSidebar/);
  assert.match(layout, /<HomeAppMenuSidebar/);
  assert.match(layout, /lg:grid-cols-\[240px_minmax\(0,1fr\)\]/);
  assert.match(layout, /data-alo-menu-surface="true"/);
  assert.doesNotMatch(layout, /className="alo-launcher"|className="alo-tabs"/);
});

test("Alo Sports wählt Tag und Liga im Inhalt statt in Navigationsfeldern (Alo 1.250)", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/sports.tsx"), "utf8");
  const parts = readFileSync(resolve(root, "src/components/sports/SportsParts.tsx"), "utf8");
  // Sidebar-Navigationsfelder sind komplett entfernt (Alo 1.250).
  assert.doesNotMatch(route, /sidebar=\{/);
  assert.doesNotMatch(route, /Alo Fu\u00dfball \u00f6ffnen/);
  assert.match(route, /aria-label="Tage"/);
  assert.match(route, /<CompetitionNav competitions=\{competitions\} title="Ligen" \/>/);
  assert.match(parts, /to="\/football"\s+search=\{\{ liga: competition\.id \}\}/);
  assert.match(route, /<AppPageHeader/);
});

test("Alo Fußball verzichtet auf Sidebar-Navigation (Alo 1.250)", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/football.tsx"), "utf8");
  assert.doesNotMatch(route, /sidebar=\{/);
  assert.doesNotMatch(route, /Sports-\u00dcbersicht/);
  assert.match(route, /<AppPageHeader/);
  assert.match(route, /aria-labelledby="football-title"/);
});

test("Areas und Tools verzichten auf Sidebar-Navigationsfelder (Alo 1.250)", () => {
  const root = process.cwd();
  const areas = readFileSync(resolve(root, "src/components/alo/AloMobileShell.tsx"), "utf8");
  const tools = readFileSync(resolve(root, "src/routes/_authenticated/tools.tsx"), "utf8");
  assert.doesNotMatch(areas, /sidebar=\{/);
  assert.doesNotMatch(tools, /sidebar=\{/);
  assert.match(areas, /HOME_OTHER_AREAS\.map/);
  assert.match(tools, /ALO_WORKSPACE_TOOLS/);
});

test("the games catalog offers app-specific sidebar actions outside fullscreen games", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/games.tsx"), "utf8");
  assert.match(route, /import \{ HomeAppMenuSidebar \} from "@\/components\/HomeAppMenuLayout"/);
  assert.match(route, /<HomeAppMenuSidebar/);
  assert.match(route, /ariaLabel="Alo-Spiele"/);
  const sidebar = route.match(/<HomeAppMenuSidebar[^>]*className="([^"]+)"/)?.[1];
  const classes = new Set(sidebar?.split(/\s+/));
  for (const token of ["absolute", "bottom-0", "left-0", "top-0", "z-[80]"]) {
    assert.ok(classes.has(token), token);
  }
  assert.match(route, /<\/HomeAppMenuSidebar>/);
  assert.match(route, /search=\{\{ game: entry\.game \}\}/);
  assert.match(route, /to="\/"/);
  assert.match(route, /Zur Alo-Startseite/);
  assert.match(route, /setMenuOpen\(\(open\) => !open\)/);
});

test("settings have a single category hub and no repeated sidebar on detail pages", () => {
  const root = process.cwd();
  const page = readFileSync(
    resolve(root, "src/routes/_authenticated/profile-page-impl.tsx"),
    "utf8",
  );
  const flow = readFileSync(resolve(root, "src/components/settings/SettingsFlow.tsx"), "utf8");
  assert.doesNotMatch(page, /SettingsActionsSidebar|AloPageSidebarTrigger/);
  assert.doesNotMatch(flow, /<nav|scrollIntoView/);
  assert.match(page, /to="\/profile"[\s\S]*?aria-label="Zurück zu Einstellungen"/);
  assert.equal((page.match(/<SettingsCategoryScreen>/g) ?? []).length, 2);
  assert.equal((page.match(/<SettingsCover\b/g) ?? []).length, 2);
  assert.match(page, /const groups = filterProfileSettingsGroups\(query\)/);
  assert.equal((page.match(/groups\.map\(\(group, index\) =>/g) ?? []).length, 1);
  assert.match(page, /data-settings-category-list="true"/);
  assert.doesNotMatch(page, /Alo \u00b7 Einstellungen/);
});

test("Alo Trainingsprogramme use one compact header and the shared Training navigation", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/programs.tsx"), "utf8");
  const sidebar = readFileSync(
    resolve(root, "src/components/training/TrainingActionsSidebar.tsx"),
    "utf8",
  );
  const navigation = readFileSync(resolve(root, "src/components/TopNav.tsx"), "utf8");
  assert.doesNotMatch(route, /HomeAppMenuSidebar|TrainingActionsSidebar|DesignView|SportPageIntro/);
  assert.equal((route.match(/<AppPageHeader /g) ?? []).length, 1);
  assert.match(navigation, /tab\("programs", "Programme", CalendarDays, \{ to: "\/programs" \}\)/);
  assert.match(sidebar, /aria-label="Trainingsnavigation"/);
  assert.match(sidebar, /to: "\/training"/);
  assert.match(sidebar, /to: "\/programs"/);
  assert.match(sidebar, /to: "\/exercises"/);
  assert.match(sidebar, /to: "\/coach"/);
  assert.match(sidebar, /aria-current=\{isActive \? "page" : undefined\}/);
  assert.match(sidebar, /grid-cols-2 gap-1 lg:grid-cols-1/);
  assert.match(sidebar, /min-h-11/);
});

test("Alo Übungen opens directly into one library with shared Training dock navigation", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/exercises.tsx"), "utf8");
  const library = readFileSync(
    resolve(root, "src/components/training/ExerciseLibrary.tsx"),
    "utf8",
  );
  const navigation = readFileSync(resolve(root, "src/components/TopNav.tsx"), "utf8");
  const dock = readFileSync(resolve(root, "src/lib/alo-area-dock.ts"), "utf8");
  assert.doesNotMatch(
    route,
    /HomeAppMenuSidebar|TrainingActionsSidebar|SportPageIntro|AppPageHeader|AloHomeLink|DesignView/,
  );
  assert.match(route, /<h1 className="sr-only">Übungen<\/h1>\s+\{library\}/);
  assert.equal((route.match(/<ExerciseLibrary /g) ?? []).length, 1);
  assert.doesNotMatch(route, /lg:grid-cols-\[/);
  assert.match(navigation, /tab\("exercises", "Übungen", Dumbbell, \{ to: "\/exercises" \}\)/);
  assert.match(dock, /"\/exercises"/);
  assert.match(library, /Übungen durchsuchen/);
  assert.match(library, /to="\/calisthenics"/);
});

test("Alo Trainingsübersicht starts with the plan, without a duplicated top training menu", () => {
  const root = process.cwd();
  const dashboard = readFileSync(resolve(root, "src/components/TrainingDashboard.tsx"), "utf8");
  const navigation = readFileSync(resolve(root, "src/components/TopNav.tsx"), "utf8");
  assert.doesNotMatch(
    dashboard,
    /HomeAppMenuSidebar|TrainingActionsSidebar|lg:grid-cols-\[210px_minmax/,
  );
  assert.equal((dashboard.match(/<AppPageHeader/g) ?? []).length, 1);
  assert.ok(dashboard.indexOf("<TodayPlan") < dashboard.indexOf('aria-label="Trainingsbereiche"'));
  for (const route of ["/programs", "/exercises", "/coach"])
    assert(dashboard.includes(`to="${route}"`), route);
  assert.match(navigation, /tab\("overview", "Übersicht", Activity, \{ to: "\/training" \}\)/);
});

test("Alo Coach is a compact chat with one header and no duplicated training menu", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/coach.tsx"), "utf8");
  assert.doesNotMatch(
    route,
    /HomeAppMenuSidebar|TrainingActionsSidebar|DesignView|classic-only|sport-only/,
  );
  assert.equal((route.match(/<AppPageHeader/g) ?? []).length, 1);
  assert.match(route, /grid-cols-1 grid-rows-\[auto_minmax\(0,1fr\)\]/);
  assert.match(route, /className="flex min-h-0 min-w-0 flex-col"/);
  assert.match(route, /data-coach-thread=""[\s\S]*?className="min-h-0 flex-1 overflow-y-auto"/);
  // The field for writing stays above the dock instead of below the end of the window.
  assert.match(
    route,
    /h-\[calc\(var\(--app-viewport-height,100dvh\)-var\(--homebar-bottom-space,0px\)/,
  );
});

test("Marketplace shares responsive collection navigation without displaying duplicate controls", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/marketplace.tsx"), "utf8");
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  assert.equal((route.match(/<MarketplaceCollectionSidebar/g) ?? []).length, 2);
  assert.equal((route.match(/sidebarClassName="hidden lg:block"/g) ?? []).length, 2);
  assert.equal((route.match(/activeCollection=\{activeCollection\}/g) ?? []).length, 4);
  assert.equal((route.match(/onSelect=\{setActiveCollection\}/g) ?? []).length, 2);
  assert.equal((route.match(/onCollectionChange=\{setActiveCollection\}/g) ?? []).length, 2);
  assert.match(catalog, /export function MarketplaceCollectionSidebar/);
  assert.match(catalog, /className="alo-marketplace-categories[^"]*lg:hidden"/);
  assert.equal((catalog.match(/MARKETPLACE_COLLECTIONS\.map/g) ?? []).length, 2);
  assert.match(catalog, /aria-pressed=\{selected\}/);
  assert.match(catalog, /onClick=\{\(\) => onSelect\(collection\.id\)\}/);
  assert.match(catalog, /onCollectionChange\(collection\.id\)/);
});

test("Alo Browser offers one shared accessible app navigation menu on mobile and desktop", () => {
  const root = process.cwd();
  const browser = readFileSync(resolve(root, "src/components/browser/AloBrowser.tsx"), "utf8");
  const css = readFileSync(resolve(root, "src/components/browser/alo-browser.css"), "utf8");
  assert.doesNotMatch(browser, /HomeAppMenuSidebar/);
  assert.equal(
    (browser.match(/<BrowserAppNavigation onNavigate=\{closeTools\} \/>/g) ?? []).length,
    1,
  );
  assert.match(browser, /<details className="alo-browser-tools"/);
  assert.match(browser, /aria-label="Browser-Menü"/);
  assert.match(browser, /<nav aria-label="Alo-Bereiche"/);
  assert.match(browser, /event.key !== "Escape"/);
  assert.match(css, /@media \(max-width: 700px\)/);
  assert.match(css, /@media \(min-width: 701px\)/);
  for (const target of ['to: "/"', 'to: "/ai"', 'to: "/chat"', 'to: "/training"', 'to: "/areas"']) {
    assert.ok(browser.includes(target), `Missing browser app link ${target}`);
  }
});

test("Alo Health relies on its inline category navigation instead of a duplicated sidebar panel", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/health.tsx"), "utf8");
  // Alo 1.253: die doppelte Navigations-Spalte (HealthActionsSidebar im HomeAppMenuSidebar-Panel)
  // ist entfernt — die horizontale Kategorien-Navigation bleibt in beiden Design-Varianten.
  assert.doesNotMatch(route, /<HomeAppMenuSidebar/);
  assert.doesNotMatch(route, /function HealthActionsSidebar/);
  assert.match(route, /aria-label="Gesundheitsbereiche"/);
  assert.match(route, /health-category-nav/);
  assert.match(route, /href="#health-today"/);
  assert.match(route, /href="#health-sources"/);
});

test("Postfach offers an accessible route home and keeps the friends link", () => {
  const root = process.cwd();
  const postfach = readFileSync(resolve(root, "src/components/postfach/PostfachPage.tsx"), "utf8");
  const homeLink = readFileSync(resolve(root, "src/components/AloHomeLink.tsx"), "utf8");
  // Ohne eigenes `back` führt die gemeinsame Kopfzeile zur Startseite.
  assert.match(postfach, /<AppPageHeader\s+title="Postfach"/);
  assert.doesNotMatch(postfach, /<AppPageHeader[^>]*\sback=/);
  assert.match(postfach, /to="\/settings\/\$category"[\s\S]*?aria-label="Freunde öffnen"/);
  assert.match(homeLink, /to="\/"/);
  assert.match(homeLink, /aria-label="Zur Alo-Startseite"/);
});
