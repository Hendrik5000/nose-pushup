import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

test("every authenticated page is guarded by an isolating error boundary", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/_authenticated/route.tsx"), "utf8");
  assert.match(route, /import \{ AloErrorBoundary \} from "@\/components\/AloErrorBoundary";/);
  assert.match(
    route,
    /<AloErrorBoundary key=\{pathname\} section="Diese Seite">\s*<Outlet \/>\s*<\/AloErrorBoundary>/,
  );
  // Beide Navigationsschalen liegen außerhalb der Fehlergrenze ihres Inhalts.
  assert.match(route, /<AppNavigation \/>\s*\{content\}/);
  assert.match(route, /<AloMobileShell\b[^>]*>\s*\{content\}\s*<\/AloMobileShell>/);
  const dock = readFileSync(resolve(root, "src/components/alo/AloMobileShell.tsx"), "utf8");
  assert.match(dock, /<AloErrorBoundary section="App-Bibliothek">/);
  assert.ok(dock.indexOf("</AloErrorBoundary>") < dock.indexOf('aria-label="Alo-Dock"'));
});

test("the home page keeps its finer-grained section boundaries on top of the route guard", () => {
  const root = process.cwd();
  const index = readFileSync(resolve(root, "src/routes/_authenticated/index.tsx"), "utf8");
  // Alo 1.269: Die Widget-Sektion hat keine eigene Boundary mehr — das
  // anpassbare Dashboard ist die Widget-Fläche der Startseite und läuft im
  // "Apps"-Boundary; die alten Grenzen wurden ehrlich zusammengeführt.
  assert.ok((index.match(/<AloErrorBoundary section=/g) ?? []).length >= 2);
  for (const section of ["Apps"]) {
    assert.match(index, new RegExp(`section="${section}"`));
  }
});

test("the boundary fallback stays honest: no fake content, retry offered", () => {
  const root = process.cwd();
  const boundary = readFileSync(resolve(root, "src/components/AloErrorBoundary.tsx"), "utf8");
  assert.match(boundary, /role="alert"/);
  assert.match(boundary, /konnte nicht geladen werden\./);
  assert.match(boundary, /Der Rest bleibt nutzbar\./);
  assert.match(boundary, /Erneut versuchen/);
  assert.doesNotMatch(boundary, /dangerouslySetInnerHTML|<script|<iframe/i);
});
