import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const css = read("alo-header-layout.css");
const parsed = postcss.parse(css);
function declaration(selectorPart: string, property: string) {
  const values: string[] = [];
  parsed.walkRules((rule) => {
    if (rule.selector.includes(selectorPart))
      rule.walkDecls(property, (decl) => {
        values.push(decl.value);
      });
  });
  return values;
}

test("authenticated areas render no shared Alo header or fixed upper module switcher", () => {
  const layout = read("routes/_authenticated/route.tsx");
  const navigation = read("components/TopNav.tsx");
  assert.match(layout, /className="authenticated-shell alo-no-global-header/);
  assert.doesNotMatch(layout, /<SportAppHeader\s*\/>|<TopNav\s*\/>/);
  assert.match(layout, /<AppNavigation\s*\/>/);
  assert.doesNotMatch(layout, /module-menu\.css|mira-immersive\.css/);
  assert.doesNotMatch(navigation, /alo-module-switcher|moduleMenu/);
  assert.match(navigation, /layout === "bottom" \|\| layout === "floating"/);
  assert.match(navigation, /hidden=\{!globalVisible\}[\s\S]*?inert=\{!globalVisible\}/);
});

test("authenticated content starts below the body safe area without a reserved header row", () => {
  for (const [property, value] of [
    ["padding-top", "0"],
    ["--homebar-top-space", "0px"],
    ["--alo-header-space", "0px"],
  ]) {
    const values = declaration(".authenticated-shell.alo-no-global-header", property);
    assert.ok(values.length >= 2 && values.every((current) => current === value), property);
  }
  assert.match(css, /\.alo-no-global-header > \.alo-module-surface\s*\{\s*padding-top: 0/);
  assert.match(read("styles.css"), /body\s*\{[\s\S]*?padding-top: env\(safe-area-inset-top/);
  assert.doesNotMatch(css, /alo-header-first|alo-top-module-offset/);
});

test("horizontal app swipes are disabled while all former header destinations move into the hub", () => {
  const layout = read("routes/_authenticated/route.tsx");
  const hub = read("routes/_authenticated/index.tsx");
  const areas = read("components/alo/AloMobileShell.tsx");
  const tools = read("routes/_authenticated/tools.tsx");
  const menus = read("lib/home-app-menus.ts");
  assert.doesNotMatch(layout, /installModuleSwipeGesture|module-swipe-gesture/);
  assert.match(hub, /to="\/tools"/);
  assert.match(tools, /ALO_WORKSPACE_MENU_ORDER/);
  assert.match(hub, /aria-label="Überall suchen"/);
  assert.match(hub, /detail: "search"/);
  assert.match(hub, /to="\/areas"/);
  assert.match(areas, /HOME_OTHER_AREAS\.map/);
  for (const route of [
    "/health",
    "/programs",
    "/calisthenics",
    "/run",
    "/season",
    "/battle",
    "/battle-league",
    "/leaderboard",
    "/clubs",
  ]) {
    assert.ok(menus.includes(`to: "${route}"`), `Areas should link to ${route}`);
  }
  assert.match(read("components/TopNav.tsx"), /\{ to: "\/ai", label: "Mira"/);
  assert.match(read("components/TopNav.tsx"), /\{ to: "\/chat", label: "Nexus Chat"/);
});

test("headerless secondary pages retain a visible title and an in-content way back", () => {
  const health = read("routes/_authenticated/health.tsx");
  const calisthenics = read("routes/_authenticated/calisthenics.tsx");
  const run = read("routes/_authenticated/run.tsx");
  const battleLeague = read("routes/_authenticated/battle-league.tsx");
  const homeLink = read("components/AloHomeLink.tsx");
  assert.match(
    health,
    /<header className="alo-health-compact-header">[\s\S]*?<h1>Gesundheit<\/h1>[\s\S]*?<AloHomeLink\b/,
  );
  assert.match(
    calisthenics,
    /<SportPageIntro[\s\S]*?title="Baue echte Kontrolle auf"[\s\S]*?<AloHomeLink\b/,
  );
  assert.match(
    run,
    /<header className="alo-run-header">[\s\S]*?<AloHomeLink \/>[\s\S]*?<h1>Laufen<\/h1>/,
  );
  assert.match(battleLeague, /<header className="alo-rank-header">[\s\S]*?to="\/battle"/);
  assert.match(battleLeague, /<h1 id="alo-battle-league-title">Battle-Liga<\/h1>/);
  assert.match(battleLeague, /<AloHomeLink \/>/);
  assert.match(homeLink, /to="\/"/);
});
