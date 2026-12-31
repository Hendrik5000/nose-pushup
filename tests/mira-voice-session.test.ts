import assert from "node:assert/strict";
import { test } from "node:test";
import { setAloOwner } from "../src/lib/alo-store";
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
  setAloOwner("voice-test-owner");
  const calls: string[] = [];
  openMiraVoice("voice-test-owner", "chat-1", async (text) => `erst: ${text}`);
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
  answerMiraVoice("voice-test-owner", "chat-1", async (text) => `dann: ${text}`);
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

test("small voice never survives a changed account or chat and late replies are discarded", async () => {
  const calls = talk();
  makeMiraVoiceSmall(true);
  let deliver!: (value: string) => void;
  answerMiraVoice(
    "voice-test-owner",
    "chat-1",
    () =>
      new Promise((resolve) => {
        deliver = resolve;
      }),
  );
  const old = askMiraByVoice("private synthetic transcript");
  setAloOwner("another-account");
  deliver("late private answer");
  assert.deepEqual(calls, ["start", "stop"]);
  assert.equal(getMiraVoice().open, false);
  assert.equal(await old, null);
  const reopened = talk();
  makeMiraVoiceSmall(true);
  answerMiraVoice("voice-test-owner", "different-chat", async () => "not permitted");
  assert.deepEqual(reopened, ["start", "stop"]);
  assert.equal(await askMiraByVoice("ignored"), null);
  const invalidated = talk();
  makeMiraVoiceSmall(true);
  setAloOwner("voice-test-owner", true);
  assert.deepEqual(invalidated, ["start", "stop"]);
  assert.equal(getMiraVoice().open, false);
  setAloOwner("another-account");
  openMiraVoice("voice-test-owner", "chat-1", async () => "not permitted");
  startMiraVoice(() => assert.fail("stale owner may not open microphone"));
  setAloOwner(null);
});
