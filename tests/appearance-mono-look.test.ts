import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { THEMES } from "../src/lib/theme.ts";
import { DESIGN_STYLES } from "../src/lib/design-style.ts";
import { NAVIGATION_LAYOUTS } from "../src/lib/navigation-layout.ts";

const source = readFileSync(new URL("../src/components/ThemePicker.tsx", import.meta.url), "utf8");

test("Alo Monochrom combines established theme, style and navigation choices", () => {
  assert.match(source, /selectPreset\("hig", "mono", "floating"\)/);
  assert.match(source, /Alo Monochrom/);
  assert.equal(THEMES.find((theme) => theme.id === "mono")?.background, "#000000");
  assert.ok(DESIGN_STYLES.some((style) => style.id === "hig"));
  assert.ok(NAVIGATION_LAYOUTS.some((layout) => layout.id === "floating"));
});

test("the preset is an explicit choice and does not replace independent settings", () => {
  assert.match(source, /onClick=\{\(\) => selectPreset\("hig", "mono", "floating"\)\}/);
  const preset = source.slice(
    source.indexOf("const selectPreset"),
    source.indexOf("const current = THEMES", source.indexOf("const selectPreset")),
  );
  assert.match(preset, /if \(savingRef.current\) return;/);
  assert.doesNotMatch(preset, /applyCustomAccent|applyThemeMode|applyMenuAccent/);
  assert.match(source, /Hell-\/Dunkelmodus, Menüfarbe und eigener Akzent bleiben separat/);
  assert.match(source, /selectPreset\("performance", "glacier", "floating"\)/);
  assert.match(source, /selectPreset\("soft", "solar", "top"\)/);
});
