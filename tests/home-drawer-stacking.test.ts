import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.272: Der App-Bereiche-Drawer liegt mit seinem Overlay über der System-Chrome", () => {
  const css = read("src/alo-sitewide-redesign.css");
  // Bugfix „Seitenmenü oben links nicht vollständig sichtbar": Der links
  // angedockte Drawer war mit z-50 UNTER der fixen Homebar (z-60/70) — bei
  // Top-Navigation war sein Kopf hinter der Leiste abgeschnitten. Drawer und
  // Overlay liegen jetzt auf z-80, also über beiden Chroma-Ebenen.
  assert.match(css, /\.alo-home-category-drawer\[data-slot="dialog-content"\]/);
  assert.match(css, /z-index:\s*80 !important/);
  assert.match(css, /\[data-slot="dialog-overlay"\]:has\(~ \.alo-home-category-drawer\)/);
  // Der Fix ist ehrlich im Stylesheet dokumentiert
  assert.match(css, /nicht vollständig sichtbar/);

  // Das Overlay trägt jetzt ein stabiles data-slot-Attribut (Additiv in der
  // geteilten Dialog-Primitive), damit der Drawer-Overlay gezielt gehoben wird.
  const dialog = read("src/components/ui/dialog.tsx");
  assert.match(dialog, /data-slot="dialog-overlay"/);
});
