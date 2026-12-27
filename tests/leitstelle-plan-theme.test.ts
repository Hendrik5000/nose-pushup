import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveLeitstellePlanTheme } from "../src/lib/leitstelle-plan-theme.ts";

const panel = readFileSync(
  new URL("../src/components/admin/AloLeitstellePanel.tsx", import.meta.url),
  "utf8",
);

test("explicit app color scheme takes priority over system preference", () => {
  assert.equal(resolveLeitstellePlanTheme("dark", false), "dark");
  assert.equal(resolveLeitstellePlanTheme("light", true), "light");
  assert.equal(resolveLeitstellePlanTheme("only dark", false), "dark");
  assert.equal(resolveLeitstellePlanTheme("only light", true), "light");
});

test("normal, combined, and missing schemes follow system fallback", () => {
  for (const root of ["normal", "", "light dark", "dark light"]) {
    assert.equal(resolveLeitstellePlanTheme(root, true), "dark");
    assert.equal(resolveLeitstellePlanTheme(root, false), "light");
  }
});

test("theme updates are presentation-only and keep the existing sandbox and frame", () => {
  assert.match(panel, /window\.getComputedStyle\(window\.document\.documentElement\)\.colorScheme/);
  assert.match(panel, /addEventListener\("np-theme-change", sync\)/);
  assert.match(panel, /removeEventListener\("np-theme-change", sync\)/);
  assert.match(panel, /style=\{\{ colorScheme: planTheme \}\}/);
  assert.match(panel, /style=\{\{ colorScheme: lightPlan \? "light" : "dark" \}\}/);
  assert.match(panel, /const lightPlan = showPlan && planTheme === "light"/);
  assert.match(panel, /srcDoc=\{document\}/);
  assert.match(
    panel,
    /sandbox="allow-scripts allow-forms allow-downloads allow-modals allow-popups"/,
  );
  assert.doesNotMatch(panel, /sandbox="[^"]*allow-same-origin/);
  assert.doesNotMatch(panel, /key=\{planTheme\}/);
});
