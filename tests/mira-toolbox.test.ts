import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addMiraLookup,
  MIRA_LOOKUP_MAX_CHARS,
  MIRA_SYSTEM_MAX_CHARS,
} from "../src/lib/mira-context-window.ts";
import { getMiraToolbox, wholeToolbox } from "../src/lib/mira-toolbox.ts";

test("everyday questions never open the toolbox", () => {
  for (const question of [
    "Wie kann ich einen kurzen Text schreiben?",
    "Welches Spiel soll ich heute Abend spielen?",
    "Wie bespiele ich Kinder bei Regen?",
    "Baue mir einen Trainingsplan für drei Tage",
    "Ich baue gerade Muskeln auf, was soll ich essen?",
    "Erstelle ein Logo mit einem Fuchs",
    "Wann spielt Bayern?",
    "Ich möchte Schach spielen",
    "Wie lerne ich für den Mathetest?",
    "Was hilft gegen Stress in der Schule?",
    "Der Server im Restaurant war nett",
    "Wie bekomme ich eine Angellizenz?",
    "Wie entwickelt sich ein Schmetterling?",
  ])
    assert.equal(getMiraToolbox(question), null, question);
});

test("only the fitting pages are opened, with their limits", () => {
  const game = getMiraToolbox("Welche Engine nehme ich, um ein 3D-Spiel zu entwickeln?");
  assert.match(game ?? "", /Babylon\.js/);
  assert.match(game ?? "", /nur, was diese Frage wirklich weiterbringt/);
  assert.doesNotMatch(game ?? "", /Supabase|Playwright/);
  assert.match(getMiraToolbox("Was ist Colyseus?") ?? "", /Mehrspieler/);
  assert.match(getMiraToolbox("Wie teste ich mit Playwright?") ?? "", /Browser-Tests/);
  assert.match(
    getMiraToolbox("Darf ich den Aventador Configurator übernehmen?") ?? "",
    /nicht übernehmen/,
  );
  assert.match(
    getMiraToolbox("Welche Bibliothek kann ich einbauen und was ist mit der Lizenz?") ?? "",
    /getrennt aller Assets/,
  );
  const many = getMiraToolbox("Phaser, Supabase, Playwright, DESIGN.md und AGENTS.md vergleichen");
  assert.equal(many?.split("\n\n").length, 4);
  assert.ok((many?.length ?? 0) < 5_000);
});

test("looked-up pages never push out what belongs to the person", () => {
  const own = "n".repeat(MIRA_SYSTEM_MAX_CHARS);
  const pages = getMiraToolbox("Phaser, Supabase und Playwright vergleichen");
  const system = addMiraLookup(own, pages);
  assert.ok(system.startsWith(own));
  assert.match(system, /ALO-WERKZEUGKISTE/);
  assert.ok(system.length <= MIRA_SYSTEM_MAX_CHARS + MIRA_LOOKUP_MAX_CHARS);
  assert.ok(system.endsWith(pages!), "three pages fit as a whole");
  assert.equal(addMiraLookup("kurz", null), "kurz");
});

test("both chats look things up, and the server leaves the room for it", () => {
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  for (const path of ["components/mira/SuperAiPage.tsx", "components/chat/MiraNexusPanel.tsx"])
    assert.match(read(path), /addMiraLookup\([\s\S]{0,200}getMiraToolbox\(text\)/, path);
  assert.match(read("lib/super-ai.functions.ts"), /MIRA_SYSTEM_MAX_CHARS \+ MIRA_LOOKUP_MAX_CHARS/);
  assert.doesNotMatch(wholeToolbox(), /https?:|tiktok|sk-|eyJ/i);
});
