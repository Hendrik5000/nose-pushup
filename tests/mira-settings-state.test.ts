import assert from "node:assert/strict";
import { test } from "node:test";
import { miraSettingsState, type MiraSettingsFacts } from "../src/lib/mira-settings-state";

const nothing: MiraSettingsFacts = {
  reply: { length: "standard", language: "de" },
  voice: { voice: "", tempo: "normal" },
  voiceName: null,
  active: [],
  waiting: 0,
  shared: null,
  grants: { training: false, rooms: [] },
  questions: 0,
};
const state = (facts: Partial<MiraSettingsFacts> = {}) =>
  miraSettingsState({ ...nothing, ...facts });

test("Ohne Zugang sagt der Kopf, was fehlt, und behauptet nichts", () => {
  const { ready, head, access, voice, reply, grants, sent, usage } = state();
  assert.equal(ready, false);
  assert.equal(head, "Mira braucht noch einen Zugang zur KI");
  assert.equal(access, "Noch nicht eingerichtet");
  assert.equal(voice, "Standardstimme, Tempo normal");
  assert.equal(reply, "Normal lang, Deutsch");
  assert.equal(grants, "Nichts freigegeben");
  assert.equal(sent, "Nur deine Frage und der Verlauf des Chats");
  assert.equal(usage, "Noch keine Anfrage auf diesem Gerät");
});

test("Ein ausgeschalteter Schlüssel und aufgebrauchte Fragen gelten nicht als bereit", () => {
  assert.equal(state({ waiting: 1 }).access, "Schlüssel hinterlegt, aber ausgeschaltet");
  assert.equal(state({ waiting: 1 }).ready, false);
  assert.match(state({ waiting: 1 }).way, /ist da, aber ausgeschaltet/);
  const empty = state({ shared: { remaining: 0, limit: 50 } });
  assert.equal(empty.ready, false);
  assert.match(empty.head, /keine kostenlosen Fragen/);
  assert.equal(state({ shared: { remaining: 3, limit: 50 } }).ready, true);
});

test("Jede Zeile sagt, was eingestellt ist", () => {
  const set = state({
    reply: { length: "short", language: "en", address: "informal", tone: "focused" },
    voice: { voice: "x", tempo: "brisk" },
    voiceName: "Katja",
    active: ["Google Gemini", "OpenRouter"],
    grants: { training: true, rooms: ["a", "b"] },
    questions: 1,
  });
  assert.equal(set.reply, "Kurz, Englisch, Du, direkt");
  assert.equal(set.voice, "Katja, Tempo zügig");
  assert.equal(set.access, "Google Gemini und OpenRouter sind aktiv");
  assert.equal(set.grants, "Training und 2 Nexus-Räume freigegeben");
  assert.equal(set.usage, "1 Anfrage auf diesem Gerät");
  assert.equal(
    state({ grants: { training: false, rooms: ["a"] } }).grants,
    "1 Nexus-Raum freigegeben",
  );
});
