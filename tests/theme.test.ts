import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import {
  DEFAULT_THEME,
  THEMES,
  applyCustomAccent,
  applyTheme,
  CANVAS,
  applyThemeMode,
  getStoredCustomAccent,
  getStoredTheme,
  getStoredThemeMode,
  isCustomAccentColor,
  isThemeId,
} from "../src/lib/theme";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

function mockGlobals(
  options: {
    stored?: string | null;
    themeMode?: string | null;
    customAccent?: string | null;
    blockedRead?: boolean;
    blockedWrite?: boolean;
    prefersDark?: boolean;
  } = {},
) {
  const storage = new Map<string, string>();
  if (options.stored !== undefined && options.stored !== null)
    storage.set("np-theme", options.stored);
  if (options.themeMode !== undefined && options.themeMode !== null)
    storage.set("alo-theme-mode", options.themeMode);
  if (options.customAccent !== undefined && options.customAccent !== null)
    storage.set("alo-custom-accent", options.customAccent);
  const localStorage = {
    getItem(key: string) {
      if (options.blockedRead) throw new Error("blocked storage");
      return storage.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.blockedWrite) throw new Error("blocked storage");
      storage.set(key, value);
    },
    removeItem(key: string) {
      if (options.blockedWrite) throw new Error("blocked storage");
      storage.delete(key);
    },
  };
  const metas: Array<{ attributes: Record<string, string>; removed: boolean }> = [];
  const document = {
    documentElement: {
      dataset: {} as Record<string, string>,
      style: {
        values: {} as Record<string, string>,
        setProperty(name: string, value: string) {
          this.values[name] = value;
        },
      },
    },
    head: { appendChild: (element: (typeof metas)[number]) => metas.push(element) },
    querySelectorAll(selector: string) {
      assert.equal(selector, 'meta[name="theme-color"]');
      return metas.filter((meta) => !meta.removed);
    },
    createElement(tag: string) {
      assert.equal(tag, "meta");
      const element: (typeof metas)[number] = {
        attributes: {},
        removed: false,
      };
      Object.assign(element, {
        setAttribute(name: string, value: string) {
          element.attributes[name] = value;
        },
        remove() {
          element.removed = true;
        },
      });
      return element;
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage,
      matchMedia:
        options.prefersDark === undefined ? undefined : () => ({ matches: options.prefersDark }),
    },
  });
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  return { storage, metas, document };
}

function restoreGlobal(name: "window" | "document", descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else Reflect.deleteProperty(globalThis, name);
}

afterEach(() => {
  restoreGlobal("window", originalWindow);
  restoreGlobal("document", originalDocument);
});

test("catalog contains each existing and new theme ID exactly once", () => {
  const expected = [
    "solar",
    "ember",
    "aqua",
    "neon",
    "violet",
    "mono",
    "daylight",
    "sand",
    "forest",
    "midnight",
    "rose",
    "contrast",
    "glacier",
    "glass",
  ];
  assert.deepEqual(
    THEMES.map((theme) => theme.id),
    expected,
  );
  assert.deepEqual(
    THEMES.map((theme) => theme.label),
    [
      "Orange",
      "Feuerrot",
      "Cyan",
      "Grün",
      "Violett",
      "Monochrom",
      "Tageslicht",
      "Sand",
      "Waldgrün",
      "Mitternacht",
      "Rosé",
      "Kontrast",
      "Eisblau",
      "Alo Glass",
    ],
  );
  for (const id of expected) assert.equal(isThemeId(id), true);
  assert.equal(isThemeId("not-a-theme"), false);
  assert.equal(isThemeId(null), false);
  assert.equal(DEFAULT_THEME, "glacier");
  const glacier = THEMES.find((theme) => theme.id === "glacier");
  assert.equal(glacier?.label, "Eisblau");
  assert.equal(glacier?.background, "#14181e");
  assert.equal(glacier?.card, "#20262f");
  assert.equal(glacier?.foreground, "#f1f6fb");
  for (const theme of THEMES) {
    assert.ok(["light", "dark"].includes(theme.mode));
    assert.match(theme.background, /^#[\da-f]{6}$/i);
    assert.match(theme.card, /^#[\da-f]{6}$/i);
    assert.match(theme.foreground, /^#[\da-f]{6}$/i);
    assert.equal(theme.swatch.length, 2);
  }
});

test("theme picker uses current palette copy and keeps the menu accent separate", () => {
  const picker = readFileSync(
    new URL("../src/components/ThemePicker.tsx", import.meta.url),
    "utf8",
  );
  assert.match(picker, /Farbwelten für den appweiten Farblook/);
  assert.match(picker, /Menü-Akzentfarbe\s+bleiben separat/);
  assert.doesNotMatch(picker, /Bisheriger Soft-Stil|Health-Orange|Homebar oben/);
});

test("stored theme falls back for SSR, missing and invalid values, and blocked storage", () => {
  restoreGlobal("window", undefined);
  assert.equal(getStoredTheme(), DEFAULT_THEME);
  assert.doesNotThrow(() => applyTheme("solar"));
  mockGlobals({ stored: "forest" });
  assert.equal(getStoredTheme(), "forest");
  mockGlobals({ stored: "glacier" });
  assert.equal(getStoredTheme(), "glacier");
  mockGlobals({ stored: "invalid" });
  assert.equal(getStoredTheme(), DEFAULT_THEME);
  mockGlobals({ blockedRead: true });
  assert.equal(getStoredTheme(), DEFAULT_THEME);
});

test("applyTheme updates data-theme, persists, and sets the matching theme-color meta", () => {
  const { storage, metas, document } = mockGlobals();
  for (const theme of THEMES) {
    applyTheme(theme.id);
    assert.equal(document.documentElement.dataset.theme, theme.id);
    assert.equal(storage.get("np-theme"), theme.id);
    const activeMetas = metas.filter((meta) => !meta.removed);
    assert.equal(activeMetas.length, 1);
    assert.equal(activeMetas[0]?.attributes.name, "theme-color");
    // The status bar continues the page, whatever colour world is chosen.
    assert.equal(activeMetas[0]?.attributes.content, CANVAS[theme.mode as "light" | "dark"]);
  }
});

test("applyTheme still updates document when storage writes are blocked", () => {
  const { document, metas } = mockGlobals({ blockedWrite: true });
  assert.doesNotThrow(() => applyTheme("daylight"));
  assert.equal(document.documentElement.dataset.theme, "daylight");
  assert.equal(metas.filter((meta) => !meta.removed)[0]?.attributes.content, "#ffffff");
});

function luminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(a: string, b: string) {
  const [bright, dark] = [luminance(a), luminance(b)].sort((left, right) => right - left);
  return (bright! + 0.05) / (dark! + 0.05);
}

test("all themes define semantic CSS tokens and readable foreground pairs", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const themeIds = THEMES.map((theme) => theme.id);
  const requiredTokens = [
    "background",
    "foreground",
    "card",
    "card-foreground",
    "primary",
    "primary-foreground",
    "secondary",
    "secondary-foreground",
    "muted",
    "muted-foreground",
    "accent",
    "accent-foreground",
    "destructive",
    "border",
    "input",
    "ring",
    "seg-track",
    "seg-active",
    "shadow",
    "glow-1",
    "glow-2",
  ];
  for (const id of themeIds) {
    const theme = THEMES.find((item) => item.id === id)!;
    const block = css.match(new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`))?.[1];
    assert.ok(block, `missing CSS block for ${id}`);
    for (const token of requiredTokens)
      assert.match(block!, new RegExp(`--${token}\\s*:`), `${id} missing --${token}`);
    assert.match(block!, new RegExp(`color-scheme:\\s*${theme.mode}`));
    if (id === "glacier") {
      assert.match(block!, /--background:\s*#14181e/i);
      assert.match(block!, /--card:\s*#20262f/i);
      assert.match(block!, /--foreground:\s*#f1f6fb/i);
      assert.match(block!, /--primary:\s*#9bddff/i);
      assert.match(block!, /--primary-foreground:\s*#102332/i);
    }
    assert.ok(
      contrast(theme.foreground, theme.background) >= 4.5,
      `${id}: foreground/background contrast`,
    );
    assert.ok(contrast(theme.foreground, theme.card) >= 4.5, `${id}: card foreground contrast`);

    const primary = block!.match(/--primary:\s*(#[\da-f]{6})/i)?.[1];
    const primaryForeground = block!.match(/--primary-foreground:\s*(#[\da-f]{6})/i)?.[1];
    assert.ok(primary && primaryForeground, `${id}: primary colors are explicit`);
    assert.ok(contrast(primary, primaryForeground) >= 4.5, `${id}: primary foreground contrast`);
  }
});

test("appearance mode supports automatic, light and dark without replacing the selected palette", () => {
  const { storage, document } = mockGlobals({ stored: "neon", prefersDark: true });
  assert.equal(getStoredThemeMode(), "system");
  applyTheme("neon");
  assert.equal(document.documentElement.dataset.theme, "neon");
  assert.equal(document.documentElement.dataset.themeMode, "system");
  applyThemeMode("light");
  assert.equal(storage.get("alo-theme-mode"), "light");
  assert.equal(document.documentElement.dataset.theme, "neon");
  assert.equal(document.documentElement.dataset.themeMode, "light");
  applyThemeMode("dark");
  assert.equal(document.documentElement.dataset.themeMode, "dark");
  applyThemeMode("system");
  assert.equal(document.documentElement.dataset.themeMode, "system");
});

test("custom accent colors persist, override the selected preset, and can be reset", () => {
  const { storage, document } = mockGlobals({ stored: "glacier" });
  assert.equal(getStoredCustomAccent(), null);
  assert.equal(isCustomAccentColor("#12aBcF"), true);
  assert.equal(isCustomAccentColor("red"), false);
  applyCustomAccent("#12abcf");
  assert.equal(storage.get("alo-custom-accent"), "#12abcf");
  assert.equal(document.documentElement.style.values["--primary"], "#12abcf");
  applyTheme("neon");
  assert.equal(document.documentElement.style.values["--primary"], "#12abcf");
  applyCustomAccent(null);
  assert.equal(storage.has("alo-custom-accent"), false);
  assert.equal(
    document.documentElement.style.values["--primary"],
    THEMES.find((item) => item.id === "neon")?.swatch[0],
  );
});

test("text on any own accent colour stays readable", () => {
  const { document } = mockGlobals({ stored: "glacier" });
  const steps = ["00", "33", "66", "80", "99", "cc", "ff"];
  for (const red of steps)
    for (const green of steps)
      for (const blue of steps) {
        const accent = `#${red}${green}${blue}`;
        applyCustomAccent(accent);
        const text = document.documentElement.style.values["--primary-foreground"];
        assert.ok(contrast(accent, text) >= 4.5, `${text} auf ${accent}`);
      }
});

test("appearance mode and custom accents still apply when local storage is blocked", () => {
  const { document, metas } = mockGlobals({ blockedWrite: true });
  applyThemeMode("light");
  assert.equal(document.documentElement.dataset.themeMode, "light");
  assert.equal(metas.filter((meta) => !meta.removed)[0]?.attributes.content, "#ffffff");
  applyCustomAccent("#12abcf");
  assert.equal(document.documentElement.style.values["--primary"], "#12abcf");
});

test("Glass adapts the default accent to the active color scheme only without an override", () => {
  const { document } = mockGlobals({ stored: "glass" });
  const values = document.documentElement.style.values;
  applyTheme("glass");
  assert.equal(values["--primary"], "light-dark(#086678, #94edf3)");
  assert.equal(values["--primary-foreground"], "light-dark(#ffffff, #102735)");
  applyCustomAccent("#123456");
  assert.equal(values["--primary"], "#123456");
  applyCustomAccent(null);
  assert.equal(values["--ring"], "light-dark(#086678, #94edf3)");
});
