import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.272: Der App-Bereiche-Drawer liegt mit seinem Overlay über der System-Chrome", () => {
  const css = read("src/alo-sitewide-redesign.css");
  const ruleBody = (selector: string) => {
    const start = css.indexOf(selector);
    assert.notEqual(start, -1, `CSS-Regel muss existieren: ${selector}`);
    const openBrace = css.indexOf("{", start);
    const closeBrace = css.indexOf("}", openBrace);
    assert.ok(
      openBrace >= 0 && closeBrace > openBrace,
      `CSS-Regel muss vollständig sein: ${selector}`,
    );
    return css.slice(openBrace + 1, closeBrace);
  };

  // Bugfix „Seitenmenü oben links nicht vollständig sichtbar": Der links
  // angedockte Drawer war mit z-50 UNTER der fixen Homebar (z-60/70) — bei
  // Top-Navigation war sein Kopf hinter der Leiste abgeschnitten. Drawer und
  // Overlay liegen jetzt auf z-80, also über beiden Chroma-Ebenen.
  assert.match(
    ruleBody('.alo-home-category-drawer[data-slot="dialog-content"]'),
    /z-index:\s*80 !important/,
  );
  assert.match(
    ruleBody('[data-slot="dialog-overlay"]:has(~ .alo-home-category-drawer)'),
    /z-index:\s*80 !important/,
  );
  // Der Fix ist ehrlich im Stylesheet dokumentiert
  assert.match(css, /nicht vollständig sichtbar/);

  const homeRoute = read("src/routes/_authenticated/index.tsx");
  assert.match(homeRoute, /aria-label="App-Bereiche öffnen"[\s\S]*?setHomeMenuOpen\(true\)/);
  assert.match(
    homeRoute,
    /<DialogContent\s+className="alo-home-category-drawer"\s+showCloseButton=\{false\}\s+onOpenAutoFocus=[\s\S]*?onCloseAutoFocus=/,
  );

  // Das Overlay trägt jetzt ein stabiles data-slot-Attribut (Additiv in der
  // geteilten Dialog-Primitive), damit der Drawer-Overlay gezielt gehoben wird.
  const dialog = read("src/components/ui/dialog.tsx");
  assert.match(dialog, /data-slot="dialog-overlay"/);
});

test("the docked App-Bereiche drawer resets the dialog's independent CSS translation", () => {
  const css = read("src/alo-sitewide-redesign.css");
  const rule = css.match(/\.alo-home-category-drawer\s*\{([^}]+)\}/)?.[1];
  assert.ok(rule);
  assert.match(rule, /inset:\s*0 auto 0 0\s*!important/);
  assert.match(rule, /(?:^|\n)\s*translate:\s*none\s*!important/);
});
