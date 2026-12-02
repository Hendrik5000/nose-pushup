/**
 * Alo 1.233: Arbeitsbereich-Kontext (Phase 2) und Tastatur-/Zeiger-Parität.
 * Quelle-basierter Regressionstest — keine gerenderte Abnahme.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("Alo 1.233: Arbeitsbereich merkt sich den zuletzt genutzten Bereich gerätelokal", () => {
  const src = read("src/components/alo/AloWorkspace.tsx");
  assert.ok(src.includes("WORKSPACE_LAST_TAB_KEY"), "Konstante für letzten Reiter fehlt");
  assert.ok(
    src.includes('from "@/lib/local-store"') &&
      src.includes("readLocal") &&
      src.includes("writeLocal"),
    "Speicherung muss über den alo-local-Speicher laufen",
  );
  // Generisches Öffnen ("menu") stellt den letzten Reiter wieder her:
  assert.ok(
    src.includes('next === "menu" ? readLocal<Tab | null>(WORKSPACE_LAST_TAB_KEY, null) : null'),
    "Generisches Öffnen muss den letzten Reiter wiederherstellen",
  );
  // Wiederherstellung validiert den gespeicherten Reiter gegen TABS:
  assert.ok(
    src.includes("TABS.some((t) => t.id === saved)"),
    "Gespeicherter Reiter muss gegen die Tab-Liste validiert werden",
  );
});

test("Alo 1.233: Tastaturbedienung bleibt gleichwertig (Strg+K, Dialog-Fluchtweg)", () => {
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  // Globale Suche per Tastatur:
  assert.ok(
    workspace.includes('"k"') && workspace.includes("e.preventDefault()"),
    "Strg/⌘+K für die Suche fehlt",
  );
  // Dialog-Primitiv (Radix) liefert Escape-Schließen und Fokus-Rückgabe:
  assert.ok(
    workspace.includes("</Dialog>") && workspace.includes("</DialogContent>"),
    "Arbeitsbereich muss den Dialog-Primitiv nutzen",
  );
  // Sichtbare Fokus-Ringe sitewide:
  const styles = read("src/styles.css");
  assert.ok(styles.includes(":focus-visible"), "Globale focus-visible-Regel fehlt");
});

test("Alo 1.233: bewusst offen — echte Parallel-Fenster werden nicht simuliert", () => {
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  // Es darf keine fake "Multi-Window"-API erfunden werden; der Arbeitsbereich
  // bleibt ein Bereich pro Öffnung (ehrliche Website-Grenze, Phase 2):
  assert.ok(
    !workspace.includes("splitView") && !workspace.includes("multiWindow"),
    "Keine simulierte Mehrfenster-Funktion einführen",
  );
});
