import assert from "node:assert/strict";
import test from "node:test";
import { createMiraChatTitle } from "../../../src/apps/mira/mira-chat-title.ts";

test("Mira titles keep the topic, drop polite prompt framing, and stop at whole words", () => {
  assert.equal(
    createMiraChatTitle(
      "Mira, kannst du mir bitte erklären, wie ich meinen Trainingsplan sinnvoll anpasse? Danach noch etwas.",
    ),
    "Trainingsplan sinnvoll anpasse",
  );
  assert.equal(
    createMiraChatTitle("Wie kann ich eine Wochenroutine für Krafttraining planen?"),
    "Wochenroutine Krafttraining",
  );
});

test("asking for an idea is named after the topic, not after the asking", () => {
  assert.equal(
    createMiraChatTitle(
      "Hast du eine Idee, wie ich meine Woche mit wenig Zeit sportlich gestalten kann?",
    ),
    "Woche wenig Zeit",
  );
  assert.equal(createMiraChatTitle("Hast du Tipps für besseren Schlaf?"), "Besseren Schlaf");
  assert.equal(createMiraChatTitle("Hast du Ideen?"), "Ideen");
});

test("an app request is named after the app", () => {
  assert.equal(
    createMiraChatTitle(
      "Entwickle mir eine individuelle App: Ein Trink-Tracker: Ich trage jedes Glas Wasser ein.",
    ),
    "Trink-Tracker",
  );
  assert.equal(
    createMiraChatTitle(
      "Entwickle mir ein individuelles Spiel: Ein Labyrinth mit drei Leveln, in dem ich Kristalle sammle.",
    ),
    "Labyrinth drei Leveln",
  );
  assert.equal(createMiraChatTitle("Baue mir eine App"), "Baue App");
});

test("Mira titles normalize spacing and punctuation while preserving meaningful names", () => {
  assert.equal(createMiraChatTitle("  Nexus   Chat: Fotos & Nachrichten!!!  "), "Nexus Chat Fotos");
  assert.equal(createMiraChatTitle("Mira"), "Mira");
});

test("Mira title length stays short without a mid-word truncation or dangling conjunction", () => {
  const title = createMiraChatTitle(
    "Erstelle einen ausführlichen Vergleich der Trainingsübersicht, Gym-Partnerschaft und Gesundheitsdaten für die nächste Woche.",
  );
  assert.ok(title.length <= 32, `${title} should be at most 32 characters`);
  assert.doesNotMatch(title, /\b(?:und|oder|für|mit|der|die|das|den|dem)$/iu);
  assert.ok(!title.endsWith("…"));
});

test("empty, punctuation-only, and request-only input falls back to a useful new-chat label", () => {
  assert.equal(createMiraChatTitle("   "), "Neuer Chat");
  assert.equal(createMiraChatTitle("!!! ???"), "Neuer Chat");
  assert.equal(createMiraChatTitle("Bitte kannst du mir helfen"), "Neuer Chat");
});
