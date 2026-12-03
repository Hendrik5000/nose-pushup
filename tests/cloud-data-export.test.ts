import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildCloudExportPayload,
  CLOUD_EXPORT_FORMAT,
  CLOUD_EXPORT_SPECS,
  summarizeCloudExport,
  type CloudExportTableResult,
} from "../src/lib/cloud-data-export.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Jeder Export-Bereich existiert wirklich in der Datenbank mit der richtigen Schlüsselspalte", () => {
  const types = read("src/integrations/supabase/types.ts");
  assert.ok(CLOUD_EXPORT_SPECS.length >= 12, "zu wenige Export-Bereiche");
  assert.equal(CLOUD_EXPORT_SPECS.find((spec) => spec.table === "profiles")?.key, "id");
  for (const spec of CLOUD_EXPORT_SPECS) {
    const block = types.match(new RegExp(`^      ${spec.table}: \\{`, "m"));
    assert.ok(block, `Tabelle ${spec.table} existiert nicht in types.ts`);
    const tableStart = types.indexOf(block[0]);
    const tableEnd = types.indexOf("\n      },", tableStart);
    const body = types.slice(tableStart, tableEnd);
    assert.match(
      body,
      spec.key === "id" ? /^ {10}id: /m : /^ {10}user_id: /m,
      `${spec.table} hat keine ${spec.key}-Spalte`,
    );
  }
});

test("Der Export-Bundle bleibt ehrlich: geladene Zeilen, benannte Fehler, klaren Umfang", () => {
  const results = [
    { spec: CLOUD_EXPORT_SPECS[1], ok: true, rows: [{ count: 40 }, { count: 60 }] },
    { spec: CLOUD_EXPORT_SPECS[2], ok: false, rows: [], error: "connection reset" },
    { spec: CLOUD_EXPORT_SPECS[0], ok: true, rows: [{ id: "u1" }] },
  ];
  const payload = buildCloudExportPayload({
    exportedAt: "2024-01-10T12:00:00Z",
    userId: "u1",
    results,
  });
  assert.equal(payload.format, CLOUD_EXPORT_FORMAT);
  assert.equal(payload.exportedAt, "2024-01-10T12:00:00Z");
  assert.equal(payload.userId, "u1");
  // Fehlgeschlagene Bereiche werden benannt, nicht still weggelassen
  assert.deepEqual(payload.data[CLOUD_EXPORT_SPECS[2].table], { error: "connection reset" });
  assert.deepEqual(payload.data[CLOUD_EXPORT_SPECS[1].table], [{ count: 40 }, { count: 60 }]);
  // Ehrlicher Umfangstext: was NICHT drin ist
  assert.match(payload.scope, /RLS/);
  assert.match(payload.scope, /ohne Backups/);
  const failed = payload.summary.find((entry) => !entry.ok);
  assert.equal(failed?.rows, 0);
  assert.equal(failed?.ok, false);
});

test("Der Status-Text nennt Erfolge, Nullfälle und Fehlbereiche beim Namen", () => {
  const okRows: CloudExportTableResult[] = [
    { table: "workouts", label: "Trainings (Liegestütze)", ok: true, rows: 42 },
    { table: "health_entries", label: "Health-Einträge", ok: true, rows: 7 },
  ];
  assert.match(summarizeCloudExport(okRows), /2 von 2 Bereichen, 49 Einträge/);
  const empty: CloudExportTableResult[] = [
    { table: "workouts", label: "Trainings (Liegestütze)", ok: true, rows: 0 },
  ];
  assert.match(summarizeCloudExport(empty), /Enthält keine Einträge/);
  const mixed: CloudExportTableResult[] = [
    { table: "workouts", label: "Trainings (Liegestütze)", ok: true, rows: 42 },
    { table: "runs", label: "Läufe", ok: false, rows: 0 },
  ];
  assert.match(summarizeCloudExport(mixed), /1 von 2 Bereichen, 42 Einträge/);
  assert.match(summarizeCloudExport(mixed), /Nicht geladen: Läufe/);
  const allFailed: CloudExportTableResult[] = [
    { table: "runs", label: "Läufe", ok: false, rows: 0 },
  ];
  assert.match(summarizeCloudExport(allFailed), /Export fehlgeschlagen/);
});

test("AloPrivacy bietet den Cloud-Export neben dem bestehenden lokalen Export an", () => {
  const privacy = read("src/components/alo/AloPrivacy.tsx");
  // Bestand unverändert: lokaler Export bleibt bestehen
  assert.match(privacy, /alo-meine-daten\.json/);
  assert.match(privacy, /Meine lokalen Alo-Daten exportieren/);
  // Neu: Cloud-Export mit ehrlichen Grenzen
  assert.match(privacy, /exportCloudData/);
  assert.match(privacy, /alo-cloud-daten\.json/);
  assert.match(privacy, /CLOUD_EXPORT_SPECS/);
  assert.match(privacy, /\.eq\("user_id" as never, userId\)/);
  assert.match(privacy, /\.eq\("id" as never, userId\)/);
  assert.match(privacy, /werden im Status benannt statt still weggelassen/);
  assert.match(privacy, /keine Nexus-Cloudnachrichten/);
  // Ergebnisse gehen in den ehrlichen Status-Text
  assert.match(privacy, /summarizeCloudExport\(tableResults\)/);
  // Fehler je Bereich werden erfasst
  assert.match(privacy, /ok: false/);
});
