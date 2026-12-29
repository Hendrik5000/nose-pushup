import test from "node:test";
import assert from "node:assert/strict";
import { setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
import {
  favoriteForMessage,
  favoritesForTarget,
  visibleFavoriteMessages,
  readNexusFavorites,
  setNexusFavorite,
  removeUnavailableNexusFavorites,
} from "../src/lib/nexus-message-favorites.ts";
test("favorites store IDs only; same message id in another conversation cannot expose its content", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const message = { id: "m1", room_id: "r1", conversation_id: null, content: "private text" };
    const ref = favoriteForMessage(message)!;
    const rows = setNexusFavorite("one", epoch, ref, true);
    assert.equal(rows.length, 1);
    assert.equal(setNexusFavorite("one", epoch, ref, true).length, 1);
    assert.equal(favoritesForTarget(rows, { kind: "room", id: "r2" }).length, 0);
    assert.deepEqual(
      visibleFavoriteMessages(rows, { kind: "room", id: "r1" }, [
        { ...message, room_id: "r2" },
        message,
      ]),
      [message],
    );
    assert.equal(favoriteForMessage({ ...message, conversation_id: "also" }), null);
    assert.ok([...data.values()].every((value) => !value.includes("private text")));
    assert.throws(() =>
      removeUnavailableNexusFavorites("one", epoch, { kind: "room", id: "r1" }, [], false),
    );
    assert.equal(readNexusFavorites("one", epoch).length, 1);
    setAloOwner("two");
    assert.deepEqual(readNexusFavorites("two", getAloOwnerEpoch()), []);
    assert.throws(() => setNexusFavorite("one", epoch, ref, false));
    setAloOwner("one");
    const current = getAloOwnerEpoch();
    assert.throws(() => setNexusFavorite("one", epoch, ref, false));
    assert.equal(
      removeUnavailableNexusFavorites("one", current, { kind: "room", id: "r2" }, [], true).length,
      1,
    );
    assert.equal(
      removeUnavailableNexusFavorites("one", current, { kind: "room", id: "r1" }, [], true).length,
      0,
    );
  } finally {
    setAloOwner(null);
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
