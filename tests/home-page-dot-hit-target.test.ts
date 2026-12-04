import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const home = readFileSync(
  new URL("../src/routes/_authenticated/index.tsx", import.meta.url),
  "utf8",
);

// Alo 1.271 (Qualitäts-Sweep): Die Pager-Dots wurden mit Alo 1.270 von der
// Startseite entfernt (Home = Dashboard, Apps im „App-Bereiche"-Menü). Die
// dazugehörigen CSS-Regeln in vier Stylesheets sind bereinigt — dieser Test
// pinnt die Entfernung als Regression, damit der tote Code nicht zurückkommt.

test("Alo 1.271: Die entfernten Home-Pager-Dots hinterlassen keine toten CSS-Regeln", () => {
  for (const dead of [".alo-launcher-page-dot", ".alo-launcher-page-indicators"]) {
    assert.ok(!styles.includes(dead), `toter CSS-Selektor sollte entfernt sein: ${dead}`);
  }
  // Die Startseite rendert weiterhin keine Dots (Owner-Entscheidung 1.270)
  assert.doesNotMatch(home, /alo-launcher-page-dot/);
  assert.doesNotMatch(home, /aria-current=\{currentHomePage === page \? "page" : undefined\}/);
});

test("Alo 1.271: Die entfernten alten Home-Widget-Selektoren bleiben aus den Stylesheets entfernt", () => {
  assert.ok(!styles.includes("data-home-widget-id"), "toter Selektor data-home-widget-id");
});

test("fullscreen Home keeps its black edge-to-edge shell and 10px app icon corners", () => {
  assert.match(
    styles,
    /body:has\(main\.alo-oneui9-fullscreen-home\) main\.alo-oneui9-fullscreen-home\s*\{[^}]*width:\s*100vw !important;[^}]*background:\s*#000 !important;/s,
  );
  assert.match(
    styles,
    /\.alo-oneui9-fullscreen-home \.alo-tablet-home-apps :is\(a, button, div\) > span:first-child\s*\{[^}]*border-radius:\s*10px !important;/s,
  );
});
