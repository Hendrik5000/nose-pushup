import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.271: Die fixe Seitenleiste wird nicht mehr von der fixen System-Chrome verdeckt", () => {
  const css = read("src/alo-page-sidebar.css");
  // Bugfix „Seitenleiste aus dem Sichtfeld": Die Desktop-Seitenleiste war
  // fixed inset-y-0 mit z-10 und lag damit UNTER der fixen Homebar (z-50/60) —
  // Kopf oder Fuß waren je nach Navigations-Layout hinter der Leiste verborgen.
  // Sie richtet sich jetzt an denselben Freiflächen-Variablen aus wie die Shell.
  assert.match(css, /\.alo-page-sidebar\.fixed \{/);
  assert.match(css, /top:\s*var\(--homebar-top-space/);
  assert.match(css, /bottom:\s*var\(--homebar-bottom-space/);
  assert.match(css, /height:\s*auto/);
  // Der Fix ist dokumentiert (ehrliche Begründung im Stylesheet)
  assert.match(css, /Seitenleiste aus dem Sichtfeld/);
});

test("Alo 1.271: Der Dashboard-Hero öffnet das App-Bereiche-Menü direkt", () => {
  const home = read("src/components/home/HomeDashboard.tsx");
  assert.match(home, /onOpenApps\?: \(\) => void/);
  assert.match(home, /Apps öffnen/);
  assert.match(home, /LayoutGrid/);
  // HIG-Rituale am klickbaren Element (app-weites Muster)
  assert.match(home, /active:scale-\[0\.98\]/);
  assert.match(home, /focus-visible:ring-2 focus-visible:ring-ring/);
  assert.match(home, /min-h-11/);

  const index = read("src/routes/_authenticated/index.tsx");
  assert.match(index, /onOpenApps=\{\(\) => setHomeMenuOpen\(true\)\}/);
});

test("Alo 1.271: Die toten Home-Selektoren sind aus allen Stylesheets entfernt", () => {
  for (const file of [
    "src/styles.css",
    "src/alo-visual-refresh.css",
    "src/alo-sitewide-redesign.css",
    "src/alo-mobile.css",
  ]) {
    const css = read(file);
    for (const dead of [
      "data-home-widget-id",
      ".alo-launcher-page-dot",
      ".alo-launcher-page-indicators",
    ]) {
      assert.ok(!css.includes(dead), `${file}: toter Selektor sollte entfernt sein: ${dead}`);
    }
  }
});
