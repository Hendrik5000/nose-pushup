import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { deleteMessage, readChatStoreForSearch } from "../src/lib/local-chat.ts";

function localFixture(blockWrites = false) {
  const saved = new Map<string, string>();
  const key = "nose-pushup-local-chat:account-a";
  const otherKey = "nose-pushup-local-chat:account-b";
  const row = {
    id: "message",
    room_id: null,
    conversation_id: "chat",
    user_id: "account-a",
    content: "synthetic",
    created_at: "2026-12-27",
    edited_at: null,
    reply_to_id: null,
  };
  const store = {
    rooms: [],
    dms: [],
    messages: [row, { ...row, id: "reply", user_id: "account-b", reply_to_id: "message" }],
    reactions: [{ id: "r", message_id: "message", user_id: "account-b", emoji: "👍" }],
  };
  saved.set(key, JSON.stringify(store));
  saved.set(otherKey, JSON.stringify({ ...store, messages: [{ ...row, user_id: "account-b" }] }));
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (blockWrites) throw Error("read only");
        saved.set(k, v);
      },
    },
    configurable: true,
  });
  return {
    saved,
    key,
    otherKey,
    store,
    restore: () => {
      if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage);
      else Reflect.deleteProperty(globalThis, "localStorage");
    },
  };
}

test("local deletion confirms only an exact own message in the current conversation", () => {
  const f = localFixture();
  try {
    const prior = f.saved.get(f.otherKey);
    assert.equal(deleteMessage("account-a", "message", { kind: "dm", id: "wrong" }), false);
    assert.equal(deleteMessage("account-a", "reply", { kind: "dm", id: "chat" }), false);
    assert.equal(
      deleteMessage(
        "account-a",
        "message",
        { kind: "dm", id: "chat" },
        { ...f.store.messages[0], content: "stale" },
      ),
      false,
    );
    assert.equal(deleteMessage("account-a", "message", { kind: "dm", id: "chat" }), true);
    const remaining = readChatStoreForSearch("account-a");
    assert.deepEqual(
      remaining?.messages.map((m) => [m.id, m.reply_to_id]),
      [["reply", null]],
    );
    assert.deepEqual(remaining?.reactions, []);
    assert.equal(f.saved.get(f.otherKey), prior);
  } finally {
    f.restore();
  }
});

test("failed or malformed local writes are not reported as deletion", () => {
  const f = localFixture(true);
  try {
    const before = f.saved.get(f.key);
    assert.equal(deleteMessage("account-a", "message", { kind: "dm", id: "chat" }), false);
    assert.equal(f.saved.get(f.key), before);
    const duplicate = { ...f.store, messages: [...f.store.messages, f.store.messages[0]] };
    f.saved.set(f.key, JSON.stringify(duplicate));
    assert.equal(deleteMessage("account-a", "message", { kind: "dm", id: "chat" }), false);
  } finally {
    f.restore();
  }
});

test("cloud cleanup is contingent on an acknowledged scoped delete and absent visible references", () => {
  const backend = readFileSync(new URL("../src/lib/chat-backend.ts", import.meta.url), "utf8");
  const deletion = backend.slice(
    backend.indexOf("export async function deleteChatMessage"),
    backend.indexOf("export type { LocalDm"),
  );
  assert.match(deletion, /\.delete\(\)\s*\.eq\("id"/);
  assert.match(deletion, /\.eq\("user_id"/);
  assert.match(deletion, /query.eq\("content" as never, expected.content as never\)/);
  assert.match(deletion, /query.eq\("attachment_url" as never, expected.attachment_url as never\)/);
  assert.match(
    deletion,
    /\.select\("id, user_id, room_id, conversation_id, attachment_url" as never\)\s*\.maybeSingle\(\)/,
  );
  assert.match(deletion, /deleted.id !== messageId[\s\S]+deleted.user_id !== userId/);
  assert.match(deletion, /isChatUploadPath\(path\)[\s\S]+path.startsWith/);
  assert.match(
    deletion,
    /!referenceError && Array.isArray\(references\) && references.length === 0/,
  );
  assert.match(deletion, /finalAccount.user\?\.id === userId\) await removeChatImage\(path\)/);
  const shell = readFileSync(
    new URL("../src/components/chat/LocalChatShell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    shell,
    /window.confirm\([\s\S]+deleteChatMessage\(userId, message.id, active, mode, message\)/,
  );
  assert.match(
    shell,
    /if \(!message \|\| message.user_id !== userId \|\| message.user_id === "system"\) return/,
  );
  assert.match(shell, /deletionRef.current = ticket/);
  assert.match(shell, /onDeleteMessage=\{\(id\) => void confirmAndDeleteMessage\(id\)\}/);
  assert.match(shell, /Löschen konnte nicht bestätigt werden/);
});
