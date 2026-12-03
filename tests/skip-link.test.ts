/**
 * Alo 1.239: Skip-Link "Zum Inhalt springen" (HIG: nur bei Tastaturfokus sichtbar).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const root = () => readFileSync("src/routes/__root.tsx", "utf8");
const layout = () => readFileSync("src/components/HomeAppMenuLayout.tsx", "utf8");
const css = () => readFileSync("src/styles.css", "utf8");

describe("skip-link", () => {
  it("__root.tsx rendert den Skip-Link vor dem App-Inhalt", () => {
    const src = root();
    assert.match(src, /<a href="#alo-hauptinhalt" className="alo-skip-link">/);
    assert.match(src, /Zum Inhalt springen/);
    const linkPos = src.indexOf("alo-skip-link");
    const childrenPos = src.indexOf("{children}");
    assert.ok(linkPos > -1 && childrenPos > linkPos, "Skip-Link muss vor {children} stehen");
  });

  it("HomeAppMenuLayout main trägt das Skip-Link-Ziel", () => {
    assert.match(layout(), /<main\s*\n\s*id="alo-hauptinhalt"/);
  });

  it("CSS blendet den Skip-Link aus und zeigt ihn nur bei :focus-visible", () => {
    const style = css();
    assert.match(style, /\.alo-skip-link \{/);
    assert.match(style, /left: -9999px;/);
    assert.match(style, /\.alo-skip-link:focus-visible \{/);
    assert.match(style, /left: 16px;/);
    const hide = style.indexOf(".alo-skip-link:focus-visible");
    assert.ok(
      style.indexOf("left: -9999px") < hide,
      "Ausblendung muss vor der Fokus-Anzeige stehen",
    );
  });
});
