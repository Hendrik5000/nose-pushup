import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  NATIVE_APP_WEB_IDS,
  NATIVE_WEB_DEFAULT_ACCENT,
  nativeAppIconStops,
  nativeAppTurn,
  nativeMiraMarkStops,
} from "../expo/app-icon-colors";
import { aloAppTurn } from "../src/lib/alo-app-sections";
import { DEFAULT_THEME, THEMES } from "../src/lib/theme";

test("every genuine Native app uses the current corresponding Web section turn", () => {
  assert.equal(Object.keys(NATIVE_APP_WEB_IDS).length, 24);
  for (const [app, web] of Object.entries(NATIVE_APP_WEB_IDS))
    assert.equal(nativeAppTurn(app), aloAppTurn(web), app);
  assert.equal(nativeAppTurn("Alo News"), 72);
  assert.equal(nativeAppTurn("Werkzeuge"), aloAppTurn("tools"));
  assert.equal(nativeAppTurn("Wecker"), aloAppTurn("alarm"));
  assert(nativeAppIconStops("Wecker", false));
  assert.equal(
    NATIVE_WEB_DEFAULT_ACCENT,
    THEMES.find((theme) => theme.id === DEFAULT_THEME)!.swatch[0],
  );
});

test("Glacier default gradients are mode-correct for Mira and consistent for real app tiles", () => {
  const cases: Record<string, [string, string]> = {
    Nexus: ["#1ca2eb", "#0064c4"],
    Postfach: ["#429df0", "#2f5ec6"],
    "Alo News": ["#ac7fe3", "#8c3ea4"],
    Health: ["#e6705e", "#b03800"],
    Rangliste: ["#d76fae", "#ac2d65"],
  };
  for (const [id, stops] of Object.entries(cases)) {
    assert.deepEqual(nativeAppIconStops(id, false), stops);
    assert.deepEqual(nativeAppIconStops(id, true), stops);
  }
  assert.deepEqual(nativeAppIconStops("Mira", false), ["#154257", "#141b40"]);
  assert.deepEqual(nativeAppIconStops("Mira", true), ["#e2f9ff", "#c1d2ff"]);
  assert.deepEqual(nativeMiraMarkStops(false), ["#7adbd1", "#86d3fa", "#cdbbfe"]);
  assert.deepEqual(nativeMiraMarkStops(true), ["#00847a", "#007aa8", "#765ead"]);
});

test("Native projection retains the reviewed Web tile and mark design constants", () => {
  const tile = readFileSync(new URL("../src/components/alo/app-icon.css", import.meta.url), "utf8");
  const mark = readFileSync(
    new URL("../src/components/mira/mira-mark.css", import.meta.url),
    "utf8",
  );
  const library = readFileSync(new URL("../expo/Library.js", import.meta.url), "utf8");
  for (const value of [
    "0.68 0.15",
    "0.51 0.17",
    "0.97 0.03",
    "0.87 0.08",
    "0.36 0.06",
    "0.24 0.07",
    "border-radius: 30%",
    "stroke-width: 1.9",
    "inline-size: 50%",
    "inline-size: 66%",
  ])
    assert(tile.includes(value), value);
  for (const value of ["0.54 calc(c * 1.5)", "0.83 calc(c * 1.15)", "--turn: -45", "--turn: 65"])
    assert(mark.includes(value), value);
  for (const name of [
    "message-circle",
    "mail",
    "heart-pulse",
    "chart-no-axes-column",
    "newspaper",
    "dumbbell",
  ])
    assert(library.includes(`lucide-react-native/icons/${name}`), name);
  assert.match(library, /originalColors\s+colors=\{colors\}/);
});
