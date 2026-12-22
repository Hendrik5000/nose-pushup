/**
 * Alo 1.241 + 1.242: Ehrlicher Leerzustand (AloEmptyState) und tabellarische Ziffern.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const component = () => readFileSync("src/components/alo/AloEmptyState.tsx", "utf8");
const browser = () => readFileSync("src/components/browser/AloBrowser.tsx", "utf8");
const health = () => readFileSync("src/components/health/PersonalExtrasPanel.tsx", "utf8");
const css = () => readFileSync("src/styles.css", "utf8");

describe("alo-empty-state", () => {
  it("bietet Icon, Titel, Hinweis und optionale Aktion ohne erfundene Inhalte", () => {
    const src = component();
    assert.match(src, /icon\?: LucideIcon/);
    assert.match(src, /title: string/);
    assert.match(src, /hint\?: string/);
    assert.match(src, /action\?: ReactNode/);
    assert.match(src, /aria-hidden="true"/);
    assert.doesNotMatch(src, /\u2713|Erfolg|Perfect/);
  });

  it("ist im Browser-Extras-Panel bei leeren Lesezeichen und Leselisten im Einsatz", () => {
    const src = browser();
    assert.match(src, /import \{ AloEmptyState \} from "@\/components\/alo\/AloEmptyState";/);
    assert.match(
      src,
      /<AloEmptyState\s*\n\s*illustration="bookmarks"\s*\n\s*title="Noch keine Lesezeichen\."/,
    );
    assert.match(
      src,
      /<AloEmptyState\s*\n\s*illustration="reading-list"\s*\n\s*title="Die Leseliste ist leer\."/,
    );
    assert.doesNotMatch(src, /Noch keine Lesezeichen gespeichert\.<\/p>/);
    assert.doesNotMatch(src, /Noch keine Seiten in der Leseliste\.<\/p>/);
  });

  it(".alo-tabular existiert und ist an Statistik-Zeilen angewendet", () => {
    assert.match(css(), /\.alo-tabular \{\s*\n\s*font-variant-numeric: tabular-nums;\s*\n\s*\}/);
    assert.match(health(), /className="alo-tabular mt-1 text-sm text-foreground"/);
    assert.match(health(), /className="alo-tabular flex items-center justify-between gap-2"/);
  });
});
