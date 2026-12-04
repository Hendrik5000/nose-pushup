import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..");
const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(repoRoot, relativePath), "utf8");

test("AloErrorBoundary isolates failures with an honest fallback and retry", () => {
  const source = readRepoFile("src/components/AloErrorBoundary.tsx");
  assert.match(source, /getDerivedStateFromError/);
  assert.match(source, /componentDidCatch/);
  assert.match(source, /role="alert"/);
  assert.match(source, /konnte nicht geladen werden\./);
  assert.match(source, /Der Rest bleibt nutzbar\./);
  assert.match(source, /Erneut versuchen/);
  assert.doesNotMatch(source, /Demo|Beispiel|Platzhalter/);
});

test("home page wraps its remaining sections in isolated error boundaries", () => {
  const home = readRepoFile("src/routes/_authenticated/index.tsx");
  assert.match(home, /import \{ AloErrorBoundary \} from "@\/components\/AloErrorBoundary"/);
  assert.doesNotMatch(home, /<AloErrorBoundary section="Dein Tag">/);
  // Alo 1.269: Die alte Widget-Sektion (eigene Boundary) ist vom anpassbaren
  // Dashboard abgelöst — Home startet jetzt im "Apps"-Boundary mit Dashboard.
  assert.doesNotMatch(home, /<AloErrorBoundary section="Widgets">/);
  assert.match(home, /<AloErrorBoundary section="Apps">/);
  assert.equal(
    (home.match(/<\/AloErrorBoundary>/g) ?? []).length,
    2,
    "Jeder geöffnete Bereich braucht eine schließende Boundary.",
  );
});
