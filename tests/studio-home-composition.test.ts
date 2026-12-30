import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const hero = readFileSync("src/components/home/HomeDashboard.tsx", "utf8");
const art = readFileSync("src/components/home/HomeLandscape.tsx", "utf8");
const css = readFileSync("src/studio-home.css", "utf8");

test("Alo start page separates the readable greeting and one navigable action group", () => {
  assert.match(
    hero,
    /studio-intro[\s\S]*?<\/h2>\s*\{space && <span>\{SPACES\[space\]\.line\}<\/span>\}\s*<\/div>\s*<nav[\s\S]*?aria-label="Schnellzugriff"/,
  );
  assert.match(hero, /Apps öffnen[\s\S]*?to="\/training"[\s\S]*?to="\/gta6"[\s\S]*?to="\/ai"/);
  assert.match(css, /\.studio-actions :is\(a, button\)[\s\S]*?min-height: 44px/);
  assert.match(
    css,
    /@container \(max-width: 480px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/,
  );
});

test("Alo horizon is decorative, with a finite entrance only when reduced motion is off", () => {
  assert.match(art, /aria-hidden="true"[\s\S]*className="studio-landscape"/);
  assert.match(art, /sky-mask[\s\S]*studio-horizon-light/);
  assert.match(
    css,
    /@media \(prefers-reduced-motion: no-preference\)[\s\S]*?\.studio-horizon-light\s*\{\s*animation: studio-horizon-arrival/,
  );
  assert.doesNotMatch(css, /\binfinite\b/);
});

test("Dashboard fog and night light follow the colour scheme and respect stillness", () => {
  assert.match(hero, /<HomeLandscape[^>]*\/>\s*<AloFog \/>/);
  assert.match(css, /--land-disc: light-dark\(/);
  assert.match(css, /\[data-theme="contrast"\][^{]*\.studio-hero \.alo-fog \{\s*display: none;/);
  assert.match(css, /html:not\(\[data-alo-motion="reduced"\]\) \{[\s\S]*?studio-ridge-rise/);
  assert.match(css, /> \[draggable="false"\] \{\s*animation: studio-widget-arrival/);
});
