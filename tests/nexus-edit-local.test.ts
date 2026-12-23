import assert from "node:assert/strict";
import test from "node:test";
import { deleteMessage, editMessage, loadChatStore, sendMessage } from "../src/lib/local-chat";

test("local Nexus edit returns existing row only and preserves other messages", () => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
    configurable: true,
  });
  try {
    const owner = "fixture-user";
    const room = loadChatStore(owner).rooms[0].id;
    const original = sendMessage(owner, { roomId: room, content: "Vorher" });
    const another = sendMessage(owner, { roomId: room, content: "Andere Nachricht" });
    const sizeBefore = values.size;
    assert.equal(editMessage("other-account", original, "Fremde Änderung"), null);
    assert.equal(values.size, sizeBefore);
    assert.equal(
      editMessage(owner, { ...original, room_id: "anderer-raum" }, "Falscher Raum"),
      null,
    );
    assert.equal(
      editMessage(owner, { ...original, conversation_id: "dm" }, "Mehrdeutige Zuordnung"),
      null,
    );
    assert.equal(editMessage(owner, original, original.content), null);
    assert.equal(editMessage(owner, original, "  "), null);
    const changed = editMessage(owner, original, "Nachher");
    assert.equal(changed?.id, original.id);
    assert.equal(changed?.content, "Nachher");
    assert.ok(changed?.edited_at);
    assert.equal(editMessage(owner, original, "Veralteter Entwurf"), null);
    assert.equal(
      loadChatStore(owner).messages.find((m) => m.id === another.id)?.content,
      "Andere Nachricht",
    );
    deleteMessage(owner, original.id);
    assert.equal(editMessage(owner, changed!, "Nicht neu anlegen"), null);
    assert.equal(
      loadChatStore(owner).messages.find((m) => m.id === original.id),
      undefined,
    );
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});
