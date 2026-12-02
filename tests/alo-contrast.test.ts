/**
 * Alo 1.240: Hoher Kontrast als A11y-Präferenz (gerätelokal, data-Attribute).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  a11yDataAttributes,
  applyA11yPrefsToDocument,
  CONTRAST_LABELS,
  DEFAULT_A11Y_PREFS,
  normalizeA11yPrefs,
} from "../src/lib/alo-preferences";

const prefsLib = () => readFileSync("src/lib/alo-preferences.ts", "utf8");
const panel = () => readFileSync("src/components/settings/LocalDataPanel.tsx", "utf8");
const css = () => readFileSync("src/styles.css", "utf8");
const root = () => readFileSync("src/routes/__root.tsx", "utf8");

describe("alo-contrast", () => {
  it("Default bleibt Standard; unbekannte Werte fallen auf Standard zurück", () => {
    assert.equal(DEFAULT_A11Y_PREFS.contrast, "standard");
    assert.equal(normalizeA11yPrefs({}).contrast, "standard");
    assert.equal(normalizeA11yPrefs({ contrast: "hoch" }).contrast, "hoch");
    assert.equal(normalizeA11yPrefs({ contrast: "krass" }).contrast, "standard");
    assert.equal(normalizeA11yPrefs(null).contrast, "standard");
  });

  it("setzt data-alo-contrast nur bei 'hoch' und verwaltet alle drei Attribute", () => {
    assert.deepEqual(a11yDataAttributes({ ...DEFAULT_A11Y_PREFS }), {});
    assert.deepEqual(a11yDataAttributes({ ...DEFAULT_A11Y_PREFS, contrast: "hoch" }), {
      "data-alo-contrast": "hoch",
    });
    const doc = {
      documentElement: {
        setAttribute: (n: string, v: string) => setCalls.push([n, v]),
        removeAttribute: (n: string) => removed.push(n),
      },
    } as unknown as Document;
    const setCalls: [string, string][] = [];
    const removed: string[] = [];
    applyA11yPrefsToDocument({ ...DEFAULT_A11Y_PREFS, contrast: "standard" }, doc);
    assert.ok(removed.includes("data-alo-contrast"));
    const names = prefsLib().match(
      /\["data-alo-text-scale", "data-alo-motion", "data-alo-contrast"\]/,
    );
    assert.ok(names, "applyA11yPrefsToDocument muss alle drei Attribut-Namen kennen");
  });

  it("Einstellungs-Panel bietet Kontrast-Auswahl mit aria-pressed", () => {
    const src = panel();
    assert.match(src, /CONTRAST_OPTIONS: ContrastPreference\[\] = \["standard", "hoch"\]/);
    assert.match(src, /role="group" aria-label="Kontrast"/);
    assert.match(src, /aria-pressed=\{a11y\.contrast === option\}/);
    assert.match(src, /CONTRAST_LABELS\[option\]/);
    assert.match(src, /DEFAULT_A11Y_PREFS/);
    assert.doesNotMatch(src, /textScale: "standard", motion: "system"/);
  });

  it("CSS hebt bei 'hoch' Gedämpftes und Grenzen an; Label ist ehrlich benannt", () => {
    const style = css();
    assert.match(style, /html\[data-alo-contrast="hoch"\] \{/);
    assert.match(style, /--muted-foreground: #d8dde5;/);
    assert.match(style, /--border: rgba\(255, 255, 255, 0\.34\);/);
    assert.match(prefsLib(), /hoch: "Hoher Kontrast"/);
    assert.match(root(), /DEFAULT_A11Y_PREFS/);
  });
});
