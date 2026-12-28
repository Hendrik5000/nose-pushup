/**
 * Alo 1.239: Skip-Link "Zum Inhalt springen" (HIG: nur bei Tastaturfokus sichtbar).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = () => readFileSync("src/routes/__root.tsx", "utf8");
const css = () => readFileSync("src/styles.css", "utf8");

describe("skip-link", () => {
  it("__root.tsx rendert den Skip-Link vor dem App-Inhalt", () => {
    const src = root();
    assert.match(
      src,
      /<a href="#alo-hauptinhalt" className="alo-skip-link" onClick=\{skipToContent\}>/,
    );
    assert.match(src, /Zum Inhalt springen/);
    const linkPos = src.indexOf("alo-skip-link");
    const childrenPos = src.indexOf("{children}");
    assert.ok(linkPos > -1 && childrenPos > linkPos, "Skip-Link muss vor {children} stehen");
  });

  it("das Ziel umschließt jede Seite und kommt nur einmal vor", () => {
    // Früher trugen nur einzelne Seiten das Ziel; auf den anderen führte der Link ins Leere.
    // Dass der Fokus wirklich im Inhalt landet, prüft tests/browser/accessibility.spec.ts.
    const target = root().indexOf('id="alo-hauptinhalt"');
    assert.ok(target > -1 && root().indexOf("<Outlet />") > target);
    const owners = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) => readFileSync(`src/${file}`, "utf8").includes('id="alo-hauptinhalt"'));
    assert.deepEqual(owners, [join("routes", "__root.tsx")]);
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
