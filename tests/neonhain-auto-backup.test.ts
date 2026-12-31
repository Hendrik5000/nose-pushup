import assert from "node:assert/strict";
import { test } from "node:test";
import { readNeonhainAutoBackup } from "../src/lib/neonhain-auto-backup.ts";
import {
  parseNeonhainExport,
  writeNeonhainSlot,
  readNeonhainSlot,
} from "../src/lib/neonhain-local-saves.ts";

const game = {
  version: 1,
  score: 42,
  checkpoints: 2,
  balance: 500,
  active: {
    model: "kaito",
    color: "#125555",
    original: "#125555",
    fuel: 80,
    damage: 5,
    visual: { paint: "stock", rim: "stock", seat: "stock", body: "stock" },
  },
  activeBay: -1,
  garage: [null, null, null],
  tuning: [],
  receipts: [],
};

test("a valid automatic backup exports the manual import format without writing anything", () => {
  const key = "alo:neonhain:auto:v1:alpha";
  const raw = JSON.stringify({ savedAt: "2026-12-31T12:00:00Z", game });
  const data = new Map([
    [key, raw],
    ["alo:neonhain:auto:v1:beta", "other"],
  ]);
  const store = { getItem: (key: string) => data.get(key) ?? null };
  const backup = readNeonhainAutoBackup(store, "alpha");
  assert.ok(backup?.valid);
  assert.equal(backup.type, "application/json");
  assert.deepEqual(parseNeonhainExport(backup.body), game);
  assert.equal(data.get(key), raw);
  assert.equal(data.size, 2);
  assert.equal(readNeonhainAutoBackup(store, "gamma"), null);
  const writable = { ...store, setItem: (k: string, v: string) => data.set(k, v) };
  assert.ok(writeNeonhainSlot(writable, "alpha", 1, parseNeonhainExport(backup.body)));
  assert.deepEqual(readNeonhainSlot(writable, "alpha", 1)?.game, game);
  assert.equal(data.get(key), raw);
});

test("an unreadable bounded automatic record is kept verbatim as a local text backup", () => {
  const raw = '{"game":{"version":99,"unrecognized":true}}';
  const data = new Map([["alo:neonhain:auto:v1:alpha", raw]]);
  const store = { getItem: (key: string) => data.get(key) ?? null };
  assert.deepEqual(readNeonhainAutoBackup(store, "alpha"), {
    filename: "neonhain-autosave-rohbackup.txt",
    body: raw,
    type: "text/plain",
    valid: false,
  });
  assert.equal(data.get("alo:neonhain:auto:v1:alpha"), raw);
  assert.equal(readNeonhainAutoBackup(store, "alpha:beta"), null);
  assert.equal(readNeonhainAutoBackup({ getItem: () => "x".repeat(16_385) }, "alpha"), null);
  assert.equal(
    readNeonhainAutoBackup(
      {
        getItem: () => {
          throw Error("denied");
        },
      },
      "alpha",
    ),
    null,
  );
});
