/**
 * Alo 1.244: Barrierefreiheits-Audit — Screenreader-Beschriftungen sitewide.
 * Audit-Ergebnis (statischer Scan, 02.12.2026): 1 echter Lückenschluss
 * (Senden-Pfeil im Nexus-Chat ohne Namen) + Konsistenz-Härtung versteckter
 * Datei-Inputs. Alle übrigen Kandidaten des Scans tragen bereits Namen
 * (sichtbarer Text, Text in JSX-Ausdrücken oder Namen über Aufrufstellen).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const chat = () => readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const photo = () => readFileSync("src/components/MiraPhotoAttach.tsx", "utf8");
const watch = () => readFileSync("src/components/SmartwatchPanel.tsx", "utf8");
const composer = () => readFileSync("src/components/chat/NexusComposer.tsx", "utf8");
const nexus = () => readFileSync("src/components/chat/NexusFriendFeatures.tsx", "utf8");
const panel = () => readFileSync("src/components/chat/MiraNexusPanel.tsx", "utf8");

describe("a11y-names-audit", () => {
  it("Beide Nexus-Senden-Buttons haben einen zugänglichen Namen", () => {
    // Ein gemeinsames Eingabefeld für alle Designs: Senden und Mikrofon tragen einen Namen.
    assert.match(composer(), /type="submit"[\s\S]*?aria-label="Nachricht senden"/);
    assert.match(composer(), /listening \? "Spracheingabe beenden" : "Spracheingabe"/);
    assert.match(panel(), /type="submit"[\s\S]*?aria-label="An Mira senden"/);
    // Kein nackter ↑-Button ohne Namen.
    for (const src of [chat(), composer(), panel()]) assert.doesNotMatch(src, /↑/);
  });

  it("Versteckte Datei-Inputs sind konsistent aus dem Fokus/Screenreader genommen", () => {
    // NexusFriendFeatures war das Vorbild; MiraPhotoAttach + SmartwatchPanel
    // wurden auf denselben Stand gebracht.
    assert.match(nexus(), /tabIndex=\{-1\}/);
    assert.match(nexus(), /aria-hidden="true"/);
    for (const src of [photo(), watch()]) {
      assert.match(src, /className="hidden"\s*\n\s*tabIndex=\{-1\}\s*\n\s*aria-hidden="true"/);
    }
  });

  it("Bestand bleibt: gelabelte Icon-Buttons im Chat haben weiterhin Namen", () => {
    assert.match(panel(), /aria-label="Zurück zum Nexus Chat"/);
    assert.match(panel(), /aria-label="Nachricht an Mira in Nexus"/);
    assert.match(composer(), /aria-label="Nachricht in Nexus Chat"/);
  });
});
