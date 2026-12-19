import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readThemeFavorites, ThemePicker } from "../src/components/ThemePicker";
import { DEFAULT_THEME, THEMES } from "../src/lib/theme";

function renderPicker() {
  return renderToStaticMarkup(createElement(ThemePicker, {}));
}

test("both previews show the same palette without switching the document mode", () => {
  const html = renderPicker();
  const label = THEMES.find((t) => t.id === DEFAULT_THEME)!.label;
  for (const [mode, title] of [
    ["light", "Hell"],
    ["dark", "Dunkel"],
  ]) {
    assert.ok(
      html.includes(`color-scheme:${mode}"><div><small>${title}</small><strong>${label}</strong>`),
    );
  }
  assert.ok(html.includes('aria-label="Eigene Akzentfarbe wählen"'));
});

test("every palette has a separate favorite button and remains selectable by default", () => {
  const html = renderPicker();
  for (const theme of THEMES) {
    assert.ok(
      html.includes(
        `aria-label="${theme.label} – ${theme.description}" aria-pressed="${theme.id === DEFAULT_THEME}"`,
      ),
    );
    assert.ok(
      html.includes(
        `</button><button type="button" class="studio-star" aria-label="Favorit: ${theme.label}" aria-pressed="false"`,
      ),
    );
  }
});

test("local favorites ignore duplicates, obsolete IDs, broken data and blocked storage", (t) => {
  let raw = '["rose","old",null,"rose","solar"]';
  const reads: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem(key: string) {
          if (raw === "blocked") throw new Error("blocked");
          reads.push(key);
          return raw;
        },
      },
    },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
  });
  assert.deepEqual(readThemeFavorites(), ["rose", "solar"]);
  assert.deepEqual(reads, ["alo-theme-favorites"]);
  for (raw of ["{}", "{", "blocked"]) assert.deepEqual(readThemeFavorites(), []);
});
