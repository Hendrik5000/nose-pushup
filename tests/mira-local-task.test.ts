import assert from "node:assert/strict";
import test from "node:test";
import {
  parseLocalMiraTask,
  parseLocalMiraEntry,
  isLocalMiraEntryCommand,
  saveMiraActionEntry,
} from "../src/lib/mira-action-cards.ts";
import { getAloOwner, getAloOwnerEpoch, setAloOwner, readRecords } from "../src/lib/alo-store.ts";

test("explicit task commands prepare actual validated data, not a write", () => {
  const task = parseLocalMiraTask("Aufgabe: Einkaufen bis 2027-01-03");
  assert.equal(task?.title, "Einkaufen");
  assert.equal(task?.due, "2027-01-03");
  assert.equal(parseLocalMiraTask("Create a task: Read")?.title, "Read");
  assert.equal(parseLocalMiraTask("Erstelle mir eine Aufgabe: Buch lesen")?.title, "Buch lesen");
  assert.equal(parseLocalMiraTask("Was ist eine Aufgabe: Einkaufen"), null);
  assert.equal(parseLocalMiraTask("Aufgabe: Einkaufen bis 2027-02-30"), null);
  assert.equal(parseLocalMiraTask("Aufgabe: https://example.com"), null);
  assert.equal(parseLocalMiraTask("Aufgabe: " + "x".repeat(81)), null);
});

test("only explicit save writes; old account epoch and other account are rejected", () => {
  const previousOwner = getAloOwner();
  const original = globalThis.window;
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("a");
    const epoch = getAloOwnerEpoch();
    const card = parseLocalMiraTask("Aufgabe: Test")!;
    assert.equal(readRecords("a").length, 0);
    assert.throws(() => saveMiraActionEntry(card, "b", epoch));
    setAloOwner("b");
    setAloOwner("a");
    assert.throws(() => saveMiraActionEntry(card, "a", epoch));
    assert.equal(readRecords("a").length, 0);
    assert.equal(saveMiraActionEntry(card, "a", getAloOwnerEpoch()).body.done, false);
    assert.equal(readRecords("a").length, 1);
    assert.equal(readRecords("b").length, 0);
  } finally {
    setAloOwner(previousOwner);
    Object.defineProperty(globalThis, "window", {
      value: original,
      configurable: true,
      writable: true,
    });
  }
});

test("offline note proposals preserve the full validated content without a provider", () => {
  const text = "Ein längerer eigener Text. ".repeat(10).trim();
  const note = parseLocalMiraEntry("Notiz: " + text);
  assert.ok(note?.type === "createAloEntry");
  assert.equal(note.kind, "note");
  assert.equal(note?.text, text);
  assert.ok(note && note.title.length <= 80);
  const englishNote = parseLocalMiraEntry("Save a note: Hello");
  assert.ok(englishNote?.type === "createAloEntry");
  assert.equal(englishNote.title, "Hello");
  assert.equal(isLocalMiraEntryCommand("Notiz:"), true);
  assert.equal(parseLocalMiraEntry("Notiz:"), null);
  assert.equal(parseLocalMiraEntry("Notiz: https://example.com"), null);
  assert.equal(parseLocalMiraEntry("Notiz: " + "x".repeat(601)), null);
  assert.equal(isLocalMiraEntryCommand("Was ist eine Notiz?"), false);
  const task = parseLocalMiraEntry("Aufgabe: Beispiel");
  assert.ok(task?.type === "createAloEntry");
  assert.equal(task.kind, "task");
});
