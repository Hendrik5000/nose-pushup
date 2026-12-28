import assert from "node:assert/strict";
import test from "node:test";
import {
  createNexusOutgoing,
  loadNexusOutbox,
  pendingNexusMessages,
  saveNexusOutbox,
} from "../src/lib/nexus-outbox.ts";

const stored = new Map<string, string>();
let full = false;
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    removeItem: (key: string) => stored.delete(key),
    setItem: (key: string, value: string) => {
      if (full) throw new Error("quota");
      stored.set(key, value);
    },
  },
});
const room = { kind: "room", id: "r1" } as const;
const dm = { kind: "dm", id: "r1" } as const;

test("an outgoing message has its final id and exactly one target from the start", () => {
  const inRoom = createNexusOutgoing("me", room, "Hallo", "answer");
  assert.match(inRoom.message.id, /^[0-9a-f-]{36}$/);
  assert.equal(inRoom.message.room_id, "r1");
  assert.equal(inRoom.message.conversation_id, null);
  assert.equal(inRoom.message.reply_to_id, "answer");
  assert.equal(inRoom.status, "sending");
  const direct = createNexusOutgoing("me", dm, "Hallo", null);
  assert.equal(direct.message.room_id, null);
  assert.equal(direct.message.conversation_id, "r1");
  assert.notEqual(direct.message.id, inRoom.message.id);
});

test("unsent text survives a reload as not sent, per account and without pictures", () => {
  const text = createNexusOutgoing("me", room, "Bleibt da", null);
  const picture = createNexusOutgoing("me", room, "", null, {
    blob: new Blob(["x"]),
    type: "image/png",
    name: "x.png",
    url: "blob:x",
  });
  const foreign = createNexusOutgoing("other", room, "Fremd", null);
  assert.equal(saveNexusOutbox("me", [text, picture, foreign]), true);
  const restored = loadNexusOutbox("me");
  assert.deepEqual(
    restored.map(({ message, status }) => [message.id, message.content, status]),
    [[text.message.id, "Bleibt da", "failed"]],
  );
  assert.deepEqual(loadNexusOutbox("other"), []);
  saveNexusOutbox("me", []);
  assert.equal(stored.size, 0);
});

test("broken or foreign entries in storage are ignored, a full storage is reported", () => {
  const entry = createNexusOutgoing("me", room, "Hallo", null);
  const key = "np-chat-outbox:me";
  for (const value of ["{", "null", '{"a":1}', "[null,1,{}]"]) {
    stored.set(key, value);
    assert.deepEqual(loadNexusOutbox("me"), [], value);
  }
  stored.set(
    key,
    JSON.stringify([
      { ...entry, owner: "other" },
      { ...entry, message: { ...entry.message, user_id: "other" } },
      { ...entry, target: { kind: "everyone", id: "x" } },
      entry,
    ]),
  );
  assert.equal(loadNexusOutbox("me").length, 1);
  full = true;
  assert.equal(saveNexusOutbox("me", [entry]), false);
  full = false;
});

test("a message is on its way only in its own chat and only until it is confirmed", () => {
  const first = createNexusOutgoing("me", room, "Eins", null);
  const second = createNexusOutgoing("me", dm, "Zwei", null);
  const all = [first, second];
  assert.deepEqual(pendingNexusMessages(all, "me", room, []), [first]);
  assert.deepEqual(pendingNexusMessages(all, "me", dm, []), [second]);
  assert.deepEqual(pendingNexusMessages(all, "other", room, []), []);
  assert.deepEqual(pendingNexusMessages(all, "me", null, []), []);
  assert.deepEqual(pendingNexusMessages(all, "me", room, [first.message]), []);
});
