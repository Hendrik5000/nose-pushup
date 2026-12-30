import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const repoRoot = resolve(import.meta.dirname, "..");

test("Formularfelder ohne sichtbares Label haben einen aria-label", () => {
  // Jeder Eintrag: Datei -> erwarteter zugänglicher Name (aria-label).
  const namedFields: Array<[string, string[]]> = [
    ["src/components/NotificationSettings.tsx", ['aria-label="Erinnerungszeit"']],
    ["src/components/PublicProfileSettings.tsx", ['aria-label="Profil-Adresse"']],
    ["src/components/AiProviderSettings.tsx", ['aria-label="Modell-Name"']],
    [
      "src/components/HealthConnectPanel.tsx",
      ['aria-label="Schritte"', 'aria-label="Kalorien (kcal)"', 'aria-label="Schlaf in Stunden"'],
    ],
    ["src/components/MiraPowerPanel.tsx", ['aria-label="Notizen durchsuchen"']],
    ["src/components/browser/BrowserOmnibox.tsx", ['aria-label="Suchen oder Adresse eingeben"']],
    ["src/components/browser/BrowserMiraPanel.tsx", ['aria-label="Mira-Befehl oder Frage"']],
    ["src/routes/_authenticated/coach.tsx", ['aria-label="Nachricht an den Coach"']],
    ["src/routes/_authenticated/battle.index.tsx", ['aria-label="Beitritts-Code"']],
  ];
  for (const [file, labels] of namedFields) {
    const content = readFileSync(resolve(repoRoot, file), "utf8");
    for (const label of labels) {
      assert.ok(
        content.includes(label),
        `${file} erwartet ${label} (Platzhalter allein ist kein gültiger zugänglicher Name)`,
      );
    }
  }
});

test("Die Club-Formulare benennen Eingaben sichtbar", () => {
  const source = readFileSync(resolve(repoRoot, "src/routes/_authenticated/clubs.tsx"), "utf8");
  const feed = readFileSync(resolve(repoRoot, "src/components/clubs/ClubFeed.tsx"), "utf8");
  assert.match(feed, /<label>\s*Nachricht an \{clubName\}\s*<LineField\b/);
  for (const label of ["Einladungscode", "Clubname", "Motto \\(optional\\)"]) {
    assert.match(source, new RegExp(`<label>\\s*${label}\\s*<(input|LineField)\\b`));
  }
});
