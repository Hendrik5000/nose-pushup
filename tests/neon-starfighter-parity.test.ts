import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PRIVATE_GAME_IDS } from "../src/lib/private-game-policy";

// Alo 1.235 (Notion Item 10): Der Notion-Prototyp "Neon Starfighter – Spiel-Prototyp"
// (v12 "Arcade Command Center", Stand 17.11.2026) wurde Zeile für Zeile gegen den
// Repo-Stand verglichen. Der Repo-Stand (server-only-v2, seit Alo 1.173) enthält
// sämtliche Prototyp-Mechaniken und zusätzlich die CSP-/Sandbox-Härtung, die der
// Notion-Prototyp (externes Tailwind-/Font-CDN) unter der Alo-CSP gar nicht laden
// könnte. Dieser Test verankert die Feature-Parität als Regressionsschutz.

const GAME_PATH = "private-game-preview/neon-starfighter.html";

const PROTOTYPE_FEATURES: ReadonlyArray<readonly [string, RegExp, string]> = [
  ["Klassen Interceptor/Valkyrie", /class-valkyrie[\s\S]{0,200}Valkyrie Heavy/],
  ["Klassen-Auswahl verdrahtet", /setClass\(/],
  ["Upgrade-Shop Schild/Waffe/Combo", /function buyUpgrade\(/],
  ["Upgrade-Preise/Level", /Stufe["']?\s*\+|up\.(shield|weapon|combo)/],
  ["Waffen-Arsenal Blaster/Scatter/Railgun", /session\.weapon==="railgun"/],
  ["Waffen-Kauf und -Ausstattung", /function buyWeapon\(/],
  ["Missionen/Achievements", /function checkMissions\(\)/],
  ["Missions-Belohnungen in Credits", /session\.credits\+=m\.reward/],
  ["Ränge", /const RANKS=/],
  ["Pilotenname/Abzeichen (Profil)", /session\.pilot/],
  ["Avatar-Auswahl", /avatar-option/],
  ["Combo-System", /maxCombo=Math\.max\(maxCombo,combo\)/],
  ["EMP-Ladung und Entladung", /function fireEmp\(\)/],
  ["Sektor-Boss", /bossKills\+\+/],
  ["Boss-HP-Leiste", /boss\.hp\/boss\.maxHp/],
  ["Hacking-Minigame", /function tryHack\(\)/],
  ["Elite-Gegner", /e\.type==="elite"/],
  ["Powerups Triple/Reparatur", /p\.type==="triple"/],
  ["Screenshake", /shake\*=\.86/],
  ["Treffer-Blitz", /flash>0/],
  ["Wellen-Warnung", /warnTimer>0/],
  ["Flügel-Animation", /flap=Math\.sin\(e\.t\)/],
  ["Sitzungsbest/Highscore", /session\.best/],
  ["Credits-Ökonomie", /Math\.floor\(score\/10\)/],
] as const;

test("Neon Starfighter im Repo deckt die komplette Mechanik des Notion-Prototyps ab (v12-Parität)", () => {
  const game = readFileSync(GAME_PATH, "utf8");
  const missing = PROTOTYPE_FEATURES.filter(([, pattern]) => !pattern.test(game)).map(
    ([label]) => label,
  );
  assert.deepEqual(missing, [], `Repo-Stand fehlt Prototyp-Mechanik: ${missing.join(", ")}`);
});

test("Neon Starfighter bleibt CSP-konform: keine externen Ressourcen, keine CDN-Abhängigkeiten", () => {
  const game = readFileSync(GAME_PATH, "utf8");
  assert.match(game, /Content-Security-Policy/);
  assert.match(game, /default-src 'none'/);
  assert.ok(
    !/https?:\/\//.test(game),
    "Spieldokument darf keine externen URLs laden (Alo-CSP: default-src 'none')",
  );
  assert.ok(!game.includes("<script src="), "keine externen Skripte");
  assert.ok(!game.includes("<link "), "keine externen Stylesheets/Fonts");
});

test("Neon Starfighter bleibt server-only: kein öffentliches Asset, Auslieferung nur über geschützte Serverfunktion", () => {
  assert.ok(
    existsSync(GAME_PATH),
    "Spieldokument liegt in private-game-preview/, nicht in public/",
  );
  assert.ok(!existsSync("public/neon-starfighter.html"), "keine öffentliche Kopie");
  const functions = readFileSync("src/lib/private-game.functions.ts", "utf8");
  assert.match(
    functions,
    /neonStarfighterDocument from "\.\.\/\.\.\/private-game-preview\/neon-starfighter\.html\?raw"/,
  );
  assert.match(functions, /requireSupabaseAuth/);
  assert.match(functions, /withAuthenticatedGameAccess/);
  const gamesRoute = readFileSync("src/routes/_authenticated/games.tsx", "utf8");
  assert.match(gamesRoute, /srcDoc=\{currentDocument\}/);
  assert.match(gamesRoute, /sandbox="allow-scripts"/);
  assert.ok(
    !gamesRoute.includes('sandbox="allow-scripts allow-same-origin"'),
    "Sandbox darf nicht allow-same-origin erhalten",
  );
  assert.ok(PRIVATE_GAME_IDS.includes("neon-starfighter"));
});
