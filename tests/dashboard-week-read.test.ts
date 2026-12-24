import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readTasks, tasksStorageKey } from "../src/lib/tasks";
import { readTimetable, readTimetableForEdit, timetableStorageKey } from "../src/lib/timetable";

const userId = "account-one";
const readers = [
  { read: readTasks, key: tasksStorageKey },
  { read: readTimetable, key: timetableStorageKey },
  { read: readTimetableForEdit, key: timetableStorageKey },
];

test("Fehlender Eintrag und gespeichertes leeres Array sind tatsächlich leer", () => {
  for (const { read } of readers) {
    assert.deepEqual(read({ getItem: () => null }, userId), []);
    assert.deepEqual(read({ getItem: () => "[]" }, userId), []);
  }
});

test("Beschädigter JSON-Inhalt und falsche Grundstruktur sind keine leere Liste", () => {
  for (const { read } of readers) {
    for (const value of ["", "{", "null", "{}", "42", '"text"']) {
      assert.throws(() => read({ getItem: () => value }, userId));
    }
  }
});

test("Verweigerter Speicherzugriff meldet Fehler statt null Aufgaben oder Termine", () => {
  for (const { read } of readers) {
    assert.throws(() =>
      read(
        {
          getItem() {
            throw new Error("storage denied");
          },
        },
        userId,
      ),
    );
  }
});

test("Ein wiederhergestellter Speicher wird beim zweiten Versuch kontogebunden gelesen", () => {
  for (const { read, key } of readers) {
    let denied = true;
    const value = '[{"id":"valid-id","title":"Mathe","day":0,"start":"08:00","end":"09:00"}]';
    const storage = {
      getItem(storageKey: string) {
        if (denied) throw new Error("storage denied");
        return storageKey === key(userId) ? value : null;
      },
    };
    assert.throws(() => read(storage, userId));
    denied = false;
    assert.equal(read(storage, userId).length, 1);
    assert.deepEqual(read(storage, "account-two"), []);
  }
});

test("Wochenblick blendet alle Zähler bei Fehler aus und ermöglicht erneutes Lesen ohne Schreiben", () => {
  const source = readFileSync("src/components/DashboardWeekCard.tsx", "utf8");
  assert.match(source, /const loaded = readState === "ready"/);
  assert.match(source, /readState === "error"\s*\? "Nicht verfügbar"/);
  assert.match(source, /setEntries\(\[\]\);\s*setTasks\(\[\]\);\s*setReadState\("error"\)/);
  assert.match(source, /setRetry\(\(value\) => value \+ 1\)/);
  assert.match(source, /\}, \[userId, retry\]\)/);
  assert.match(source, /<AccountWeekCard key=\{userId\}/);
  assert.doesNotMatch(source, /\.setItem\(|\.removeItem\(/);
});
