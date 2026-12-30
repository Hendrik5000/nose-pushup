import assert from "node:assert/strict";
import { test } from "node:test";
import { createMiraVoiceTranscript, splitSpokenText } from "../src/lib/mira-voice-transcript";

test("What is heard becomes a line once it is sent, and the answer follows it", () => {
  const talk = createMiraVoiceTranscript();
  let drawn = 0;
  const leave = talk.subscribe(() => drawn++);
  talk.hear("Wie wird");
  talk.hear("Wie wird");
  assert.equal(drawn, 1, "the same words again are nothing new");
  talk.hear("Wie wird das Wetter?");
  assert.deepEqual(talk.get(), { lines: [], heard: "Wie wird das Wetter?", said: null, beat: 2 });
  talk.add("you", "Wie wird das Wetter?");
  talk.add("mira", "Mild.");
  assert.deepEqual(talk.get().lines, [
    { id: 0, from: "you", text: "Wie wird das Wetter?" },
    { id: 1, from: "mira", text: "Mild." },
  ]);
  assert.equal(talk.get().heard, "");
  leave();
  talk.clear();
  assert.equal(talk.get().lines.length, 0);
  assert.equal(drawn, 4);
});

test("Only real words move her face, not the silence after them", () => {
  const talk = createMiraVoiceTranscript();
  talk.hear("Hallo");
  talk.say(0);
  talk.say(7);
  assert.equal(talk.get().beat, 3);
  talk.say(null);
  talk.hear("");
  assert.equal(talk.get().beat, 3);
});

test("The answer is split at the word being spoken", () => {
  const text = "Morgen wird es mild.";
  assert.deepEqual(splitSpokenText(text, null), [text, "", ""]);
  assert.deepEqual(splitSpokenText(text, 0), ["", "Morgen", " wird es mild."]);
  assert.deepEqual(splitSpokenText(text, 7), ["Morgen ", "wird", " es mild."]);
  assert.deepEqual(splitSpokenText(text, 999), [text, "", ""]);
});
