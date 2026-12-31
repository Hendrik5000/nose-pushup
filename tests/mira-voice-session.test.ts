import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerMiraVoice,
  askMiraByVoice,
  endMiraVoice,
  getMiraVoice,
  makeMiraVoiceSmall,
  miraVoiceItem,
  openMiraVoice,
  setMiraVoicePhase,
  startMiraVoice,
} from "../src/lib/mira-voice-session";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { document: page, window: new EventTarget() });

function talk() {
  const calls: string[] = [];
  openMiraVoice("chat-1", async (text) => `erst: ${text}`);
  startMiraVoice(() => ({
    start: () => (calls.push("start"), setMiraVoicePhase("listening")),
    stop: () => void calls.push("stop"),
    interruptSpeech: () => void calls.push("quiet"),
  }));
  return calls;
}

test("a conversation made small goes on and is always seen on the island", async () => {
  const calls = talk();
  assert.equal(miraVoiceItem(getMiraVoice()), null);
  makeMiraVoiceSmall(true);
  assert.equal(miraVoiceItem(getMiraVoice())?.label, "Mikrofon ist an");
  assert.deepEqual(calls, ["start"]);
  assert.equal(await askMiraByVoice("Hallo"), "erst: Hallo");
  answerMiraVoice(async (text) => `dann: ${text}`);
  assert.equal(await askMiraByVoice("Hallo"), "dann: Hallo");
  endMiraVoice();
  assert.deepEqual(calls, ["start", "stop"]);
  assert.equal(miraVoiceItem(getMiraVoice()), null);
  assert.equal(await askMiraByVoice("Hallo"), null);
});

test("the microphone goes off as soon as Alo is out of sight", () => {
  for (const leave of [
    () => {
      page.visibilityState = "hidden";
      page.dispatchEvent(new Event("visibilitychange"));
      page.visibilityState = "visible";
    },
    () => window.dispatchEvent(new Event("pagehide")),
  ]) {
    const calls = talk();
    makeMiraVoiceSmall(true);
    leave();
    assert.deepEqual(calls, ["start", "stop"]);
    assert.equal(miraVoiceItem(getMiraVoice())?.label, "Mikrofon ist aus");
    endMiraVoice();
  }
});

test("nothing starts to listen without an open conversation", () => {
  startMiraVoice(() => assert.fail("no controller may be made"));
  makeMiraVoiceSmall(true);
  assert.equal(getMiraVoice().small, false);
});
