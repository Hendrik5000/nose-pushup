import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
const css = read("studio-details.css");

test("Studio routes load scoped styles with keyboard and reduced motion support", () => {
  for (const [file, hook] of [
    ["_authenticated/coach", "data-studio-coach"],
    ["[.]lovable.oauth.consent", "data-studio-consent"],
    ["_authenticated/profile-page-impl", "data-preferences"],
  ]) {
    const source = read("routes/" + file + ".tsx");
    assert.ok(source.includes('import "@/studio-details.css"'));
    assert.ok(source.includes(hook) && css.includes(hook));
  }
  assert.match(css, /:focus-visible\s*\{\s*outline: 2px solid/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*transition: none/);
  // Waagerecht scrollende Tabellen bleiben mit der Tastatur erreichbar.
  assert.match(
    read("components/sports/StandingsTable.tsx"),
    /className="alo-sports-table-scroll" tabIndex=\{0\} role="region" aria-label="Tabelle"/,
  );
});

test("Consent lists permissions and keeps approval and denial explicit", () => {
  const consent = read("routes/[.]lovable.oauth.consent.tsx");
  assert.equal(consent.match(/<li>/g)?.length, 3);
  assert.match(consent, /<bdi>\{clientName\}<\/bdi>/);
  assert.match(consent, /decide\(true\)[\s\S]*Zugriff erlauben/);
  assert.match(consent, /decide\(false\)[\s\S]*Ablehnen/);
});

test("Settings styles target each category and preserve state cues", () => {
  for (const category of ["profile", "training", "notifications", "privacy"]) {
    assert.ok(css.includes(`main[data-preferences="${category}"]`));
  }
  assert.ok(css.includes('[aria-checked="true"]'));
  assert.ok(css.includes('[aria-pressed="true"]'));
});
