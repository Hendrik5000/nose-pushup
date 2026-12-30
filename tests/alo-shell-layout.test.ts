import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hasAloDock } from "../src/lib/alo-area-dock";

const styles = readFileSync("src/alo-mobile-shell.css", "utf8");

test("Alo shell floating controls use layout centering, not transforms suppressed by Studio", () => {
  for (const selector of ["search", "dock", "edit", "notice"]) {
    const rule = styles.match(new RegExp(`\\.alo-shell-${selector} \\{([^}]+)\\}`))?.[1] ?? "";
    assert.match(rule, /position: fixed/);
    assert.match(rule, /inset-inline: 0/);
    assert.match(rule, /margin(?:-inline)?: (?:0 )?auto/);
    assert.doesNotMatch(rule, /(?:transform|translate|left: 50%)/);
  }
});

test("the Alo pilot allows narrow scrollable viewports to shrink below the site minimum", () => {
  assert.match(
    styles,
    /html\[data-alo-mobile-shell="true"\],\s*html\[data-alo-mobile-shell="true"\] body \{\s*min-width: 0;/,
  );
});

test("Nexus shares the Alo dock and reserves a separate row for it", () => {
  const route = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(route, /const useAloDock = hasAloDock\(pathname, gameOpen\);/);
  assert.ok(hasAloDock("/chat"));
  assert.match(shell, /data-alo-nexus=\{pathname === "\/chat" \|\| undefined\}/);
  assert.match(
    styles,
    /:is\(\[data-alo-nexus\], \[data-alo-mira\]\) \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto/,
  );
  assert.match(
    styles,
    /:is\(\[data-alo-nexus\], \[data-alo-mira\]\) \.alo-shell-dock \{\s*position: relative/,
  );
});

test("Mira fits inside its own dock row, including safe areas and keyboard resizes", () => {
  assert.match(
    styles,
    /grid-template-rows: minmax\(0, 1fr\) auto;\s*height: calc\(var\(--app-viewport-height, 100dvh\) - env\(safe-area-inset-top, 0px\)\)/,
  );
  assert.match(
    styles,
    /\[data-alo-mira\] \.alo-page-sidebar-content \{[^}]*min-height: 0 !important/,
  );
  assert.match(
    styles,
    /\[data-alo-mira\]\s+main\.alo-tablet-mira\.alo-mira-sketch-page \{[^}]*height: var\(--alo-mira-content-height\) !important/,
  );
});

test("Mira ignores stale embedded viewport heights until a touch keyboard is detected", () => {
  assert.match(styles, /\[data-alo-mira\] \{[^}]*--alo-mira-viewport-height: 100dvh/);
  assert.match(styles, /--alo-mira-viewport-height: clamp\(\s*min\(270px, 100dvh\)/);
  assert.match(styles, /grid-template-rows: minmax\(0, 1fr\) var\(--alo-shell-dock-height\)/);
});

test("the classic Mira composer wrapper keeps its own bottom gap", () => {
  assert.match(
    styles,
    /\.alo-classic-mira\.alo-mira-sketch-page\s+> \.alo-mira-sketch-composer-wrap \{[^}]*margin-block-end: 12px/,
  );
});

test("Only standalone Mira uses a flat pure-black surface in dark mode", () => {
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(shell, /data-alo-mira=\{CHATS_WITH_MIRA\.has\(pathname\) \|\| undefined\}/);
  assert.match(shell, /CHATS_WITH_MIRA = new Set\(\["\/ai", "\/mira-agent", "\/alo-code"\]\)/);
  const cleanup = styles.substring(styles.lastIndexOf("/* The standalone Mira chat"));
  assert.match(cleanup, /--alo-shell-surface: light-dark\(#fff, #000\)/);
  assert.match(cleanup, /\.sport-chat-stage[\s\S]*background: transparent !important/);
  assert.match(cleanup, /form\.alo-mira-capsule-composer[\s\S]*border: 0 !important/);
  assert.match(cleanup, /:focus-visible[\s\S]*outline: 2px solid/);
});

test("the shared dark canvas is OLED black without removing the light and contrast presets", () => {
  const studio = readFileSync("src/studio.css", "utf8");
  assert.match(studio, /--studio-paper: light-dark\(#f3f5f8, #000\)/);
  assert.match(studio, /--studio-panel: light-dark\(#fff, #181818\)/);
  assert.match(
    studio,
    /\[data-theme-mode="dark"\]:not\(\[data-theme="contrast"\]\) \{[^}]*--alo-ambient-image: none/,
  );
  assert.match(
    studio,
    /prefers-color-scheme: dark[\s\S]*\[data-theme-mode="system"\]:not\(\[data-theme="contrast"\]\) \{[^}]*--alo-ambient-image: none/,
  );
});

test("Alo app library keeps a pure black background", () => {
  assert.match(styles, /\[data-alo-library\] \{\s*--alo-shell-surface: light-dark\(#fff, #000\)/);
  assert.match(
    styles,
    /\[data-alo-library\] \.alo-shell-search input \{[^}]*background: transparent !important/,
  );
});

test("the app library scroll area stays above the search and dock on locked mobile pages", () => {
  const component = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(
    component,
    /className="alo-shell-library-scroll"\s+role="region"\s+aria-label="App-Liste"/,
  );
  assert.match(
    styles,
    /\.alo-shell-library-scroll \{[^}]*overflow-y: auto[^}]*touch-action: pan-y/,
  );
  assert.match(styles, /main\.alo-shell-library \{[^}]*grid-template-rows: minmax\(0, 1fr\) auto/);
  assert.match(
    styles,
    /\.alo-mobile-shell\[data-alo-library\] > \.alo-shell-dock \{[^}]*grid-row: 2/,
  );
});
