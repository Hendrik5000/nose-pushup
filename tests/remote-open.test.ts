import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Der Fernbedienungs-Button nutzt nur echte Server-Funktionen und rendert ehrlich", () => {
  const button = read("src/components/alo/RemoteOpenButton.tsx");
  // Echte Geräte-Quelle: listRemoteDevices (Server-Fn), kein geratener State
  assert.match(button, /listRemoteDevices\(\)/);
  // Senden über die existierende Server-Fn mit geräte-gebundenem Befehl
  assert.match(button, /sendRemoteCommand\(\{ data: \{ deviceId: device\.deviceId, route \} \}\)/);
  // Ehrlichkeit: ohne Zielgerät / bei fehlender Tabelle / während der Prüfung
  // wird NICHTS gerendert — keine tote Klick-Affordanz
  assert.match(button, /if \(phase === "checking" \|\| !device\) \{/);
  assert.match(button, /bewusst nichts rendern/);
  assert.match(button, /return null;/);
  assert.match(button, /result\.available \? \(result\.devices\[0\] \?\? null\) : null/);
  // Ehrliche Rückmeldung per Toast, mit Gerätename und echter push-Info
  assert.match(button, /toast\.success\(/);
  assert.match(button, /toast\.error\(/);
  assert.match(button, /Auf \$\{device\.label\} hinterlegt/);
  assert.match(button, /device_commands fehlt noch/);
  // Zugänglich: sprechendes aria-label, aria-busy beim Senden
  assert.match(
    button,
    /aria-label=\{`Auf einem anderen Ger\u00e4t \u00f6ffnen: \$\{routeLabel\}`\}/,
  );
  assert.match(button, /aria-busy=\{sending\}/);
  // App-weite HIG-Rituale statt Eigenweg
  assert.match(button, /active:scale-\[0\.98\]/);
  assert.match(button, /focus-visible:ring-2 focus-visible:ring-ring/);
});

test("Die Routen-Allowlist kennt die neuen Ziele Battle und Spiele", () => {
  const lib = read("src/lib/alo-remote.ts");
  assert.match(lib, /\{ route: "\/battle", label: "Battle" \}/);
  assert.match(lib, /\{ route: "\/games", label: "Spiele" \}/);
  // Der Server-Validator erlaubt nur Allowlist-Routen — daher MUSS der
  // Eintrag vor der Nutzung existieren (Verdrahtung unten nutzt beide).
});

test("Verdrahtung: „Auf Gerät öffnen“ in News, Nexus, Battles und Spielen", () => {
  const news = read("src/components/DashboardNewsCard.tsx");
  const nexus = read("src/components/DashboardNexusCard.tsx");
  const battle = read("src/components/DashboardBattleCard.tsx");
  const games = read("src/components/DashboardGamesCard.tsx");
  for (const [card, route] of [
    [news, "/postfach"],
    [nexus, "/chat"],
    [battle, "/battle"],
    [games, "/games"],
  ] as const) {
    assert.match(
      card,
      new RegExp(`import \\{ RemoteOpenButton \\} from "@/components/alo/RemoteOpenButton";`),
    );
    assert.match(card, new RegExp(`<RemoteOpenButton route="${route}" \\/>`));
  }
  // Wochen-Volumen bleibt bewusst rein lesend — keine Fernsteuerungs-Affordanz
  const weekly = read("src/components/WeeklyVolumeCard.tsx");
  assert.doesNotMatch(weekly, /RemoteOpenButton/);
});
