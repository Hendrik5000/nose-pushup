import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Konto-Upgrade-Formular verrät dem Passwortmanager den richtigen Kontext", () => {
  const profile = read("routes/_authenticated/profile-page-impl.tsx");
  // E-Mail-Feld des Upgrades: autoComplete="email" am Field
  assert.match(profile, /label="E-Mail"[\s\S]{0,200}?autoComplete="email"/);
  // Passwortfeld: neues Konto → new-password (nicht current-password)
  assert.match(profile, /type="password"[\s\S]{0,80}?autoComplete="new-password"/);
});

test("Suchfelder schlagen dem Browser keine gespeicherten Formulareinträge vor", () => {
  const exercises = read("routes/_authenticated/exercises.tsx");
  assert.equal(exercises.split('autoComplete="off"').length - 1 >= 2, true);
  assert.match(
    read("components/WorkoutNotesPanel.tsx"),
    /type="search"[\s\S]{0,60}?autoComplete="off"/,
  );
  assert.match(
    read("components/mira/SuperAiPage.tsx"),
    /type="search"[\s\S]{0,60}?autoComplete="off"/,
  );
  assert.match(
    read("components/marketplace/MarketplaceAppCatalog.tsx"),
    /type="search"[\s\S]{0,60}?autoComplete="off"/,
  );
});

test("Link-Feld der Schnellablage nutzt das url-Autocomplete", () => {
  assert.match(
    read("components/alo/QuickCapture.tsx"),
    /type="url"[\s\S]{0,60}?autoComplete="url"/,
  );
});

test("Abgeschnittene dynamische Überschriften und Namen bleiben per Tooltip voll lesbar", () => {
  const standings = read("components/sports/StandingsTable.tsx");
  assert.match(standings, /title=\{row\.name\}/);
  const profile = read("routes/_authenticated/profile-page-impl.tsx");
  assert.match(profile, /title=\{profile\?\.display_name \|\| undefined\}/);
  const superAi = read("components/mira/SuperAiPage.tsx");
  assert.match(superAi, /title=\{activeTitle\}/);
  const friends = read("components/FriendsPanel.tsx");
  assert.match(friends, /title=\{friend\.displayName\}/);
});
