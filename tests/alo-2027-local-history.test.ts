import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LAYOUT, layoutBackup, parseLayoutBackup } from "../src/lib/dashboard-layout.ts";
import { miraHistoryHit, searchMiraHistory } from "../src/lib/mira-history-search.ts";
import {
  exportMarketplaceEntryLogs,
  saveMarketplaceEntryLogRecords,
} from "../src/lib/marketplace-runtime.ts";
import type { MarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring.ts";
import { workoutRecords } from "../src/lib/workout-history.ts";

test("ALO-038: ein gesichertes Layout kommt genauso zurück", () => {
  const text = JSON.stringify(layoutBackup(DEFAULT_LAYOUT));
  assert.deepEqual(parseLayoutBackup(text), DEFAULT_LAYOUT);
  assert.deepEqual(parseLayoutBackup(JSON.stringify(layoutBackup([]))), []);
});

test("ALO-038: fremde, kaputte oder doppelte Layouts werden ganz abgelehnt", () => {
  const [first] = DEFAULT_LAYOUT;
  for (const text of [
    "",
    "null",
    "{}",
    JSON.stringify({ type: "alo-startseite", version: 2, layout: [first] }),
    JSON.stringify({ type: "alo-startseite", version: 1, layout: [first, first] }),
    JSON.stringify({ type: "alo-startseite", version: 1, layout: [first, null] }),
    JSON.stringify({ type: "alo-startseite", version: 1, layout: [{ id: "x", size: "sm" }] }),
  ])
    assert.throws(() => parseLayoutBackup(text), /keine gültige Alo-Layout-Datei/, text);
});

test("ALO-047: ein Treffer nennt die neueste passende Nachricht", () => {
  const session = {
    title: "Reise",
    messages: [
      { role: "user", content: "Wann fährt der Zug nach Köln?" },
      { role: "assistant", content: "Um neun." },
      { role: "user", content: "Und zurück aus KOELN oder Köln?" },
      { role: "assistant", content: "Um zehn." },
    ],
  };
  assert.equal(miraHistoryHit(session, "köln"), 2);
  assert.equal(miraHistoryHit(session, "reise"), -1);
  assert.equal(searchMiraHistory([session], "reise", "all").length, 1);
  assert.equal(miraHistoryHit(session, ""), -1);
});

test("ALO-134: Bestwerte zählen nur echte Steigerungen je Übung", () => {
  const row = (id: string, day: string, count: number, exercise_id = "pushup") => ({
    id,
    created_at: `${day}T12:00:00Z`,
    count,
    exercise_id,
  });
  const rows = [
    row("d", "2026-04-01", 30),
    row("a", "2026-01-01", 10),
    row("b", "2026-02-01", 20),
    row("c", "2026-03-01", 20),
    row("p", "2026-03-02", 300, "plank"),
    row("x", "kaputt", 999),
    row("n", "2026-05-01", Number.NaN),
  ];
  assert.deepEqual(
    workoutRecords(rows, "pushup").map(({ id, value, before }) => [id, value, before]),
    [
      ["d", 30, 20],
      ["b", 20, 10],
      ["a", 10, null],
    ],
  );
  assert.deepEqual(workoutRecords(rows, "squat"), []);
});

test("ALO-180: Eingaben einer Mini-App werden mit Feldnamen und nur aus ihrem Bereich exportiert", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
  const fields = [{ type: "text", label: "Buch" }] as const;
  const manifest = {
    blocks: [
      { type: "heading", text: "Lesen" },
      { type: "entry-log", title: "Gelesen", submitLabel: "Speichern", fields },
    ],
  } as unknown as MarketplaceAuthoredManifest;
  const entries = [{ createdAt: "2026-12-01T10:00:00.000Z", values: ["Momo"] }];
  saveMarketplaceEntryLogRecords(storage, "mira-personal:u1:app", 1, fields, entries);
  assert.deepEqual(exportMarketplaceEntryLogs(storage, "mira-personal:u1:app", manifest), [
    { title: "Gelesen", fields: ["Buch"], entries },
  ]);
  assert.deepEqual(exportMarketplaceEntryLogs(storage, "mira-personal:u2:app", manifest), []);
});
