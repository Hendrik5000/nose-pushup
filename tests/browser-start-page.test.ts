/**
 * Alo 1.238: Konfigurierbare Browser-Startseite (gerätelokal, ehrliche Validierung).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  emptyBrowserExtras,
  normalizeBrowserExtras,
  setBrowserStartUrl,
  MAX_BROWSER_START_URL,
} from "../src/lib/browser-extras";

const browser = () => readFileSync("src/components/browser/AloBrowser.tsx", "utf8");
const extras = () => readFileSync("src/lib/browser-extras.ts", "utf8");

describe("browser-start-page", () => {
  it("setBrowserStartUrl akzeptiert nur echte http(s)-URLs und löscht bei leerem String", () => {
    const store = emptyBrowserExtras();
    const set = setBrowserStartUrl(store, "https://news.ycombinator.com");
    assert.ok(typeof set !== "string");
    if (typeof set === "string") return;
    assert.equal(set.startUrl, "https://news.ycombinator.com");

    const cleared = setBrowserStartUrl(set, "   ");
    assert.ok(typeof cleared !== "string");
    if (typeof cleared === "string") return;
    assert.equal(cleared.startUrl, undefined);

    assert.equal(typeof setBrowserStartUrl(store, "javascript:alert(1)"), "string");
    assert.equal(typeof setBrowserStartUrl(store, "nur text"), "string");
  });

  it("normalisiert gespeicherte Startseiten erneut (nur http(s), Längen-Limit)", () => {
    const raw = {
      bookmarks: [],
      readingList: [],
      startUrl: "javascript:alert(1)",
    };
    assert.equal(normalizeBrowserExtras(raw).startUrl, undefined);
    assert.equal(
      normalizeBrowserExtras({ ...raw, startUrl: "http://example.org" }).startUrl,
      "http://example.org",
    );
    assert.ok(MAX_BROWSER_START_URL >= 100);
  });

  it("AloBrowser öffnet die Startseite einmalig, solange der erste Tab leer ist", () => {
    const src = browser();
    assert.match(src, /const configuredStart = browserExtras\.startUrl;/);
    assert.match(
      src,
      /if \(!pending && configuredStart && tabs\[0\]\?\.url === "" && tabs\[0\]\?\.mode === "home"\)/,
    );
    assert.match(src, /void openUrl\("1", configuredStart, false\);/);
  });

  it("Extras-Panel bietet Startseiten-Eingabe mit ehrlicher Rückmeldung", () => {
    const src = browser();
    assert.match(src, /const saveStartUrl = \(\) => \{/);
    assert.match(src, /setBrowserStartUrl\(browserExtras, startUrlDraft\)/);
    assert.match(src, /id="alo-browser-start-url"/);
    assert.match(src, /aria-label="Startseite des Browsers"/);
    assert.match(src, /Keine Startseite gesetzt - die Alo-Startseite bleibt aktiv\./);
    assert.match(src, /Startseite gespeichert\./);
  });
});
