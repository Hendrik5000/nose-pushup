import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { THEMES } from "../src/lib/theme";
import { DESIGN_STYLES } from "../src/lib/design-style";

const doc = readFileSync(new URL("../docs/DESIGN-SYSTEM.md", import.meta.url), "utf8");

test("DESIGN-SYSTEM.md deckt alle 13 Farbwelten mit echten IDs und Labels ab", () => {
  assert.equal(THEMES.length, 13);
  for (const theme of THEMES) {
    assert.ok(
      doc.includes(`| ${theme.id}`) && doc.includes(theme.label),
      `Farbwelt ${theme.id} (${theme.label}) fehlt in der Dokumentation`,
    );
  }
});

test("DESIGN-SYSTEM.md deckt alle 6 Designstile ab und nennt den Standard", () => {
  assert.equal(DESIGN_STYLES.length, 6);
  for (const style of DESIGN_STYLES) {
    assert.ok(doc.includes(`\`${style.id}\``), `Design-Stil ${style.id} fehlt`);
  }
  assert.match(doc, /Standard `hig`/);
});

test("DESIGN-SYSTEM.md dokumentiert die verankerten Zustands- und A11y-Standards", () => {
  for (const anchor of [
    "AloErrorBoundary",
    "aria-pressed",
    "min-h-11",
    "prefers-reduced-motion",
    'role="alert"',
    'loading="lazy"',
    "Keine zweite Farb- oder Komponentenwelt",
  ]) {
    assert.ok(doc.includes(anchor), `Anker fehlt: ${anchor}`);
  }
  // Ehrlichkeit: keine behauptete Geräteabnahme
  assert.match(doc, /nicht.*behauptet|vorbehalten/);
});
