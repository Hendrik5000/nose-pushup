import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  MARKETPLACE_MAX_ENTRY_LOG_ENTRIES,
  MARKETPLACE_PERSONAL_DATA_MANIFEST_SCHEMA_VERSION,
  buildMarketplaceMiraSystemInstructions,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import {
  clearMarketplaceEntryLogRecords,
  loadMarketplaceEntryLogRecords,
  saveMarketplaceEntryLogRecords,
  type MarketplaceEntryLogRecord,
} from "../src/lib/marketplace-runtime";

const fields = [
  { type: "text", label: "Aktivität", placeholder: "z. B. Spaziergang" },
  { type: "number", label: "Dauer", unit: "Minuten" },
  { type: "date", label: "Datum" },
] as const;

const PERSONAL_MANIFEST = {
  schemaVersion: 4,
  name: "Mein Aktivitätstagebuch",
  description: "Ein persönliches Eingabeprotokoll für eigene Aktivitäten.",
  icon: "training",
  blocks: [
    {
      type: "entry-log",
      title: "Aktivität hinzufügen",
      submitLabel: "Eintrag speichern",
      fields,
    },
    { type: "stats", items: [{ label: "Ziel", value: "Regelmäßig bewegen" }] },
  ],
};

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  get length() {
    return this.values.size;
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  firstValue() {
    return [...this.values.values()][0];
  }
}

function entry(values: readonly string[], createdAt = "2026-12-05T10:00:00.000Z") {
  return { createdAt, values } satisfies MarketplaceEntryLogRecord;
}

test("schemaVersion 4 akzeptiert ein sichtbares persönliches Eingabeprotokoll", () => {
  const manifest = validateMarketplaceAuthoredManifest(PERSONAL_MANIFEST);
  assert.equal(manifest.schemaVersion, MARKETPLACE_PERSONAL_DATA_MANIFEST_SCHEMA_VERSION);
  const log = manifest.blocks.find((block) => block.type === "entry-log");
  assert.ok(log);
  assert.equal(log.fields.length, 3);
  assert.ok(Object.isFrozen(log.fields));
  assert.ok(log.fields.every((field) => Object.isFrozen(field)));
});

test("persönliche Eingabeprotokolle sind nicht in Version 3 oder mit freien Feldern verfügbar", () => {
  assert.throws(
    () => validateMarketplaceAuthoredManifest({ ...PERSONAL_MANIFEST, schemaVersion: 3 }),
    /nur in persönlichen Apps/,
  );
  assert.throws(
    () =>
      validateMarketplaceAuthoredManifest({
        ...PERSONAL_MANIFEST,
        blocks: [
          {
            ...PERSONAL_MANIFEST.blocks[0],
            fields: [...fields, { type: "text", label: "Aktivität" }],
          },
        ],
      }),
    /eindeutig/,
  );
  assert.throws(
    () =>
      validateMarketplaceAuthoredManifest({
        ...PERSONAL_MANIFEST,
        blocks: [
          {
            ...PERSONAL_MANIFEST.blocks[0],
            fields: Array.from({ length: 6 }, (_, index) => ({
              type: "text",
              label: `Feld ${index + 1}`,
            })),
          },
        ],
      }),
    /Eingabeprotokoll/,
  );
  assert.throws(
    () =>
      validateMarketplaceAuthoredManifest({
        ...PERSONAL_MANIFEST,
        blocks: [
          {
            ...PERSONAL_MANIFEST.blocks[0],
            fields: [{ type: "text", label: "Freitext", script: "run()" }],
          },
        ],
      }),
    /Textfeld/,
  );
});

test("Mira bekommt feste Regeln für v4, Grenzen und gerätegebundene Speicherung", () => {
  const instructions = buildMarketplaceMiraSystemInstructions();
  assert.match(instructions, /schemaVersion 4/);
  assert.match(instructions, /höchstens 30 Einträge/);
  assert.match(instructions, /nicht zur gemeinsamen Veröffentlichung/);
});

test("Einträge werden scoped, begrenzt und nur in der übergebenen lokalen Storage-Instanz gespeichert", () => {
  const storage = new MemoryStorage();
  const scope = "mira-personal:user-a:app-a";
  const records = [
    entry(["Spaziergang", "25", "2026-12-05"]),
    entry(["Dehnen", "10", "2026-12-04"], "2026-12-04T10:00:00.000Z"),
  ];

  saveMarketplaceEntryLogRecords(storage, scope, 0, fields, records);
  assert.deepEqual(loadMarketplaceEntryLogRecords(storage, scope, 0, fields), records);
  assert.deepEqual(
    loadMarketplaceEntryLogRecords(storage, "mira-personal:user-b:app-a", 0, fields),
    [],
  );
  assert.deepEqual(
    loadMarketplaceEntryLogRecords(storage, scope, 0, [
      { ...fields[0], label: "Andere Aktivität" },
    ]),
    [],
  );
  assert.match(storage.firstValue() ?? "", /Spaziergang/);

  assert.throws(
    () =>
      saveMarketplaceEntryLogRecords(storage, scope, 0, fields, [
        entry(["Aktivität", "keine Zahl", "2026-12-05"]),
      ]),
    /gültige Zahl/,
  );
  assert.throws(
    () =>
      saveMarketplaceEntryLogRecords(storage, scope, 0, fields, [
        entry(["Aktivität", "20", "2026-02-30"]),
      ]),
    /gültiges Datum/,
  );
  assert.throws(
    () =>
      saveMarketplaceEntryLogRecords(
        storage,
        scope,
        0,
        fields,
        Array.from({ length: MARKETPLACE_MAX_ENTRY_LOG_ENTRIES + 1 }, () =>
          entry(["Aktivität", "20", "2026-12-05"]),
        ),
      ),
    /höchstens 30/,
  );
});

test("unlesbare gespeicherte Einträge werden blockiert statt als leerer Speicher behandelt", () => {
  const scope = "mira-personal:user-a:app-a";
  const corruptStorage = { getItem: () => "not-json" };
  assert.throws(
    () => loadMarketplaceEntryLogRecords(corruptStorage, scope, 0, fields),
    /nicht sicher geladen/,
  );
  assert.throws(
    () => loadMarketplaceEntryLogRecords({ getItem: () => "" }, scope, 0, fields),
    /nicht sicher geladen/,
  );
  assert.throws(
    () =>
      loadMarketplaceEntryLogRecords(
        {
          getItem: () => {
            throw new Error("blocked storage read");
          },
        },
        scope,
        0,
        fields,
      ),
    /blocked storage read/,
  );

  const renderer = readFileSync("src/components/marketplace/MarketplaceManifestView.tsx", "utf8");
  const preview = readFileSync(
    "src/components/marketplace/MiraMarketplaceDraftPreview.tsx",
    "utf8",
  );
  assert.ok(renderer.includes("MarketplaceEntryLogView"));
  assert.ok(renderer.includes("saveMarketplaceEntryLogRecords"));
  assert.match(renderer, /loadedScope === contentScope && loadedFromStorage/);
  assert.match(renderer, /Speichern ist gesperrt, damit sie nicht überschrieben werden/);
  assert.match(renderer, /if \(storageScope && !ready\) return false;/);
  assert.ok(preview.includes("manifest.schemaVersion <= MARKETPLACE_MANIFEST_SCHEMA_VERSION"));
});

test("App-Entfernung löscht nur die lokalen Eingabeprotokolle genau dieser App", () => {
  const storage = new MemoryStorage();
  const scopeA = "mira-personal:user-a:app-a";
  const scopeB = "mira-personal:user-a:app-b";
  saveMarketplaceEntryLogRecords(storage, scopeA, 0, fields, [entry(["Lauf", "5", "2026-12-05"])]);
  saveMarketplaceEntryLogRecords(storage, scopeB, 0, fields, [entry(["Rad", "20", "2026-12-05"])]);

  clearMarketplaceEntryLogRecords(storage, scopeA);

  assert.deepEqual(loadMarketplaceEntryLogRecords(storage, scopeA, 0, fields), []);
  assert.deepEqual(loadMarketplaceEntryLogRecords(storage, scopeB, 0, fields), [
    entry(["Rad", "20", "2026-12-05"]),
  ]);
});
