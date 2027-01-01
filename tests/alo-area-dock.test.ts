import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  hasAloAreaDock,
  hasAloAreaTabs,
  hasAloDock,
  hasAloStartDock,
} from "../src/lib/alo-area-dock";
import { activeAloDockPin } from "../src/lib/alo-dock-active";
import { parseGamesSearch } from "../src/lib/private-game-policy";

test("areas keep the dock, including settings and the games catalogue", () => {
  for (const path of ["/training", "/health", "/tools/", "/postfach", "/clubs", "/leaderboard"]) {
    assert.equal(hasAloAreaDock(path), true, path);
    assert.equal(hasAloAreaTabs(path), true, path);
  }
  for (const path of [
    "/profile",
    "/settings/appearance",
    "/settings/apps/health",
    "/games",
    "/run",
  ]) {
    assert.equal(hasAloAreaDock(path), true, path);
    assert.equal(hasAloAreaTabs(path), false, path);
  }
});

test("running activities and unknown routes never get a dock", () => {
  assert.equal(hasAloAreaDock("/games", true), false);
  assert.equal(hasAloAreaDock("/tools", true), false, "Darts inside the tools area");
  for (const path of ["/workout/push-up", "/cali-workout/planche", "/battle/abc", "/"]) {
    assert.equal(hasAloAreaDock(path), false, path);
  }
  for (const path of ["/browser", "/admin", "/trainingx"]) {
    assert.equal(hasAloAreaDock(path), false, path);
  }
});

test("Mira, Nexus and single app pages have the dock, a running game has none", () => {
  for (const path of [
    "/ai",
    "/mira-agent",
    "/alo-code",
    "/areas",
    "/chat",
    "/gta6",
    "/alarm",
    "/dashboard",
    "/shared",
    "/training",
  ]) {
    assert.equal(hasAloDock(path), true, path);
  }
  assert.equal(hasAloDock("/games"), true);
  assert.equal(hasAloDock("/games", true), false);
  assert.equal(hasAloDock("/run"), true);
  const run = readFileSync("src/routes/_authenticated/run.tsx", "utf8");
  assert.match(
    run,
    /if \(!active\) return;\s*document\.documentElement\.dataset\.aloRunning = "true"/,
  );
  assert.match(
    readFileSync("src/alo-run-compact.css", "utf8"),
    /\[data-alo-running\][^{]*\.alo-shell-dock \{\s*display: none/,
  );
  for (const path of ["/", "/auth", "/browser", "/admin", "/workout/push-up"]) {
    assert.equal(hasAloDock(path), false, path);
  }
});

test("training pages mark a pinned Training app as current", () => {
  const apps = [{ id: "training", href: "/training" }];
  for (const path of ["/programs", "/exercises", "/calisthenics", "/coach"]) {
    assert.equal(activeAloDockPin(path, apps, ["training"], []), "training", path);
    assert.equal(activeAloDockPin(path, apps, ["mira"], []), null, path);
  }
});

test("the docked row shows only the area's own labelled tabs", () => {
  const nav = readFileSync("src/components/TopNav.tsx", "utf8");
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const css = readFileSync("src/alo-mobile-shell.css", "utf8");
  assert.match(nav, /if \(docked\) return null;/);
  assert.match(nav, /const globalVisible = !docked &&/);
  assert.match(shell, /hasAloAreaTabs\(pathname\) && <AppNavigation docked \/>/);
  assert.match(
    css,
    /\[data-docked\] \.alo-context-tab-item > :is\(a, button\) \{\s*min-height: 44px/,
  );
});

test("start frame chooses Mira at root and leaves active games, workouts and login dock-less", () => {
  assert.equal(hasAloStartDock("/"), true);
  assert.equal(hasAloStartDock("/ai"), true);
  assert.equal(
    hasAloStartDock("/games", Boolean(parseGamesSearch({ game: "grid-defense" }).game)),
    false,
  );
  assert.equal(
    hasAloStartDock("/games", Boolean(parseGamesSearch({ game: "unbekannt" }).game)),
    true,
  );
  assert.equal(hasAloStartDock("/workout"), false);
  assert.equal(hasAloStartDock("/auth"), false);
});
