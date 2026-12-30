import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  applyMenuAccent,
  DEFAULT_MENU_ACCENT,
  getMenuAccentColor,
  getStoredMenuAccent,
  isMenuAccentId,
  resolveMenuAccentMode,
  MENU_ACCENTS,
} from "../src/lib/menu-accent";
import type { ThemeId } from "../src/lib/theme";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const root = read("routes/__root.tsx");
const theme = read("lib/theme.ts");
const picker = read("components/settings/MenuAccentPicker.tsx");
const styles = read("styles.css");
const sidebar = read("alo-page-sidebar.css");

function luminance(hex: string) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(first: string, second: string) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

test("menu accent offers a neutral default and keeps all four color choices independently of themes", () => {
  assert.equal(DEFAULT_MENU_ACCENT, "mono");
  assert.deepEqual(
    MENU_ACCENTS.map(({ id }) => id),
    ["mono", "blue", "purple", "green", "amber"],
  );
  assert.equal(isMenuAccentId("purple"), true);
  assert.equal(isMenuAccentId("red"), false);
  assert.equal(getMenuAccentColor("blue", "daylight"), "#1355a2");
  assert.equal(getMenuAccentColor("blue", "glacier"), "#7ccbff");
  assert.match(picker, /Wird nur lokal auf diesem Gerät gespeichert/);
  assert.match(picker, /applyMenuAccent\(id\)/);
});

test("each accent maintains at least 4.5:1 contrast on supported light and dark theme backgrounds", () => {
  const lightThemes: Array<[ThemeId, string]> = [
    ["daylight", "#f4f8ff"],
    ["sand", "#fbf4e8"],
    ["rose", "#fff4f7"],
  ];
  const darkBackgrounds = ["#000000", "#1c1c1e", "#071b14", "#081426", "#14181e"];
  for (const accent of MENU_ACCENTS) {
    for (const [, background] of lightThemes) {
      assert.ok(
        contrastRatio(accent.light, background) >= 4.5,
        `${accent.id} light contrast below 4.5:1 on ${background}`,
      );
    }
    for (const background of darkBackgrounds) {
      assert.ok(
        contrastRatio(accent.dark, background) >= 4.5,
        `${accent.id} dark contrast below 4.5:1 on ${background}`,
      );
    }
  }
});

test("theme changes and storage updates refresh menu colors without replacing the global palette", () => {
  assert.match(theme, /new Event\("np-theme-change"\)/);
  assert.match(root, /applyMenuAccent\(getStoredMenuAccent\(\), getStoredTheme\(\), false\)/);
  assert.match(root, /MENU_ACCENT_STORAGE_KEY/);
  assert.match(root, /np-theme-change/);
  assert.match(root, /alo-menu-accent-change/);
  assert.match(styles, /--menu-accent: var\(--primary\)/);
  assert.match(sidebar, /var\(--menu-accent, var\(--primary\)\)/);
});

test("settings and navigation expose keyboard focus and mobile-sized targets", () => {
  assert.match(picker, /min-h-11/);
  assert.match(picker, /aria-pressed=\{active === accent\.id\}/);
  assert.match(picker, /focus-visible:ring-2 focus-visible:ring-\[var\(--menu-accent\)\]/);
  assert.match(styles, /homebar-link\[aria-current="page"\][\s\S]*?var\(--menu-accent\)/);
});

test("light and dark appearance override the palette's default contrast", () => {
  assert.equal(resolveMenuAccentMode("glacier", "light"), "light");
  assert.equal(resolveMenuAccentMode("daylight", "dark"), "dark");
  assert.equal(resolveMenuAccentMode("glacier", "system", false), "light");
  assert.equal(resolveMenuAccentMode("daylight", "system", true), "dark");
  assert.equal(getMenuAccentColor("mono", "glacier", "system", false), "#272727");
  assert.equal(getMenuAccentColor("mono", "daylight", "system", true), "#f0f0f0");
  assert.equal(getMenuAccentColor("blue", "glacier", "light"), "#1355a2");
  assert.equal(getMenuAccentColor("blue", "daylight", "dark"), "#7ccbff");
});

test("saved color choices remain valid and neutral stays selectable", () => {
  assert.equal(isMenuAccentId("blue"), true);
  assert.equal(isMenuAccentId("mono"), true);
  assert.match(picker, /useState<MenuAccentId>\(DEFAULT_MENU_ACCENT\)/);
  // All colours share one line and wrap instead of shrinking below their names.
  assert.match(
    read("studio-appearance.css"),
    /\.studio-accents button \{[^}]*flex: 1 1 0;[^}]*min-width: min-content;/,
  );
});

test("an existing blue preference stays blue; actual system light and dark update its contrast", () => {
  const values = new Map([["alo-menu-accent", "blue"]]);
  const properties = new Map<string, string>();
  let dark = false;
  const root = {
    dataset: { theme: "glacier", themeMode: "system" },
    style: { setProperty: (name: string, value: string) => properties.set(name, value) },
  };
  const globals = globalThis as unknown as Record<string, unknown>;
  const previousWindow = globals.window;
  const previousDocument = globals.document;
  try {
    globals.window = {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
      matchMedia: () => ({ matches: dark }),
      dispatchEvent: () => true,
    };
    globals.document = { documentElement: root };
    assert.equal(getStoredMenuAccent(), "blue");
    applyMenuAccent(getStoredMenuAccent(), "glacier", false);
    assert.equal(properties.get("--menu-accent"), "#1355a2");
    dark = true;
    applyMenuAccent(getStoredMenuAccent(), "glacier", false);
    assert.equal(properties.get("--menu-accent"), "#7ccbff");
    assert.equal(values.get("alo-menu-accent"), "blue");
    applyMenuAccent("mono", "glacier");
    assert.equal(values.get("alo-menu-accent"), "mono");
    assert.equal(properties.get("--menu-accent"), "#f0f0f0");
  } finally {
    if (previousWindow === undefined) delete globals.window;
    else globals.window = previousWindow;
    if (previousDocument === undefined) delete globals.document;
    else globals.document = previousDocument;
  }
});
