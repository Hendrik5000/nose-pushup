import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  buildMiraTutorialReply,
  matchMiraTutorialQuestion,
  MIRA_TUTORIAL_EVENT,
  normalizeMiraQuestionText,
} from "../src/lib/mira-tutorials.ts";
import { getTutorial } from "../src/lib/tutorials.ts";
import { MIRA_ACTION_INSTRUCTIONS, validateMiraActionCard } from "../src/lib/mira-action-cards.ts";
import {
  formatMiraActivityLine,
  readMiraActivity,
  recordMiraActivity,
} from "../src/lib/mira-activity-log.ts";

const read = (path: string) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

function withWindow(run: () => void) {
  const store = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
    dispatchEvent: () => undefined,
  };
  const original = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = fakeWindow;
  try {
    run();
  } finally {
    (globalThis as { window?: unknown }).window = original;
  }
}

test("erkennt Zeig-mir-wie-Fragen und findet die passende Tour", () => {
  assert.equal(matchMiraTutorialQuestion("Wie funktioniert der Marketplace?")?.id, "marketplace");
  assert.equal(matchMiraTutorialQuestion("Zeig mir, wie ich den Browser benutze")?.id, "browser");
  assert.equal(matchMiraTutorialQuestion("Wie speichere ich mein Gewicht?")?.id, "health");
  assert.equal(matchMiraTutorialQuestion("Hilf mir beim ersten Training")?.id, "sports");
  assert.equal(matchMiraTutorialQuestion("Wie erstelle ich eine eigene App?")?.id, "marketplace");
  assert.equal(matchMiraTutorialQuestion("WIE FUNKTIONIERT MIRA?")?.id, "mira");
  assert.equal(matchMiraTutorialQuestion("Wie füge ich Freunde im Chat hinzu?")?.id, "nexus");
});

test("laesst Fragen ohne Anleitung oder ohne passende Tour ehrlich weg", () => {
  assert.equal(matchMiraTutorialQuestion("Wie geht es dir?"), null);
  assert.equal(matchMiraTutorialQuestion("Danke, alles klar!"), null);
  assert.equal(matchMiraTutorialQuestion(""), null);
  assert.equal(matchMiraTutorialQuestion(null), null);
  assert.equal(matchMiraTutorialQuestion("Wie ist das Wetter heute?"), null);
});

test("normalisiert Umlaute und Faelle deterministisch", () => {
  assert.equal(normalizeMiraQuestionText("Übungen"), normalizeMiraQuestionText("UEBUNGEN"));
  assert.equal(matchMiraTutorialQuestion("Wie funktioniert der Fußball?")?.id, "football");
});

test("die Antwort beschreibt die Tour ehrlich und vollstaendig", () => {
  const tutorial = getTutorial("health");
  assert.ok(tutorial);
  const reply = buildMiraTutorialReply(tutorial);
  assert.ok(reply.includes(tutorial.title));
  for (const step of tutorial.steps) {
    assert.ok(reply.includes(step.title), "reply covers step " + step.id);
  }
  assert.match(reply, /Tour starten/);
  assert.match(reply, /Ueberspringen|Überspringen/);
  assert.ok(!reply.includes("<script>"));
});

test("validiert die startTour-Karte nur mit echten Tour-Ids", () => {
  const valid = { type: "startTour", schemaVersion: 1, tutorialId: "health" };
  const parsed = validateMiraActionCard(valid);
  assert.ok(parsed);
  assert.equal(parsed.type, "startTour");
  assert.equal(validateMiraActionCard({ ...valid, tutorialId: "does-not-exist" }), null);
  assert.equal(validateMiraActionCard({ ...valid, schemaVersion: 2 }), null);
  assert.equal(validateMiraActionCard({ ...valid, unexpected: true }), null);
  assert.equal(validateMiraActionCard({ ...valid, tutorialId: 42 }), null);
  assert.equal(validateMiraActionCard({ type: "startTour", schemaVersion: 1 }), null);
});

test("Anweisungen und Event-Verdrahtung sind vorhanden", () => {
  assert.match(MIRA_ACTION_INSTRUCTIONS, /startTour/);
  assert.equal(MIRA_TUTORIAL_EVENT, "alo-tutorial-start");
  const card = read("components/mira/MiraActionCard.tsx");
  assert.match(card, /MIRA_TUTORIAL_EVENT/);
  assert.match(card, /Tour starten/);
  assert.match(card, /startTour/);
  const overlay = read("components/tutorial/TutorialOverlay.tsx");
  assert.match(overlay, /MIRA_TUTORIAL_EVENT/);
  assert.match(overlay, /startTutorial\(readState\(userId\), tutorialId\)/);
  assert.match(overlay, /runRef\.current\) return/);
});

test("Tour-Start landet ehrlich im Aktivitaetsprotokoll", () => {
  withWindow(() => {
    recordMiraActivity({ userId: "u1", kind: "tour", label: "Tour: Alo-Health-Tutorial" });
    const rows = readMiraActivity("u1");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "tour");
    assert.match(formatMiraActivityLine(rows[0]), /^Tour: /);
  });
});

test("Mira führt zu Dock und Aufgaben auf vorhandenen Routen", () => {
  assert.equal(matchMiraTutorialQuestion("Wie bearbeite ich das Dock?")?.route, "/areas");
  assert.equal(matchMiraTutorialQuestion("Wie erstelle ich eine Aufgabe?")?.id, "tasks");
});
