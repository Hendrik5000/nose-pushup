import { z } from "zod";
import { GTA6_VEHICLE_CLASSES } from "./gta6-catalog";
import { createGta6Guide, normalizeGta6Guide } from "./gta6-guide";
import {
  GTA6_BACKUP_STORAGE_KEY,
  GTA6_PROGRESS_STORAGE_KEY,
  isGta6AccountStorage,
  GTA6_TUNING_AREAS,
  GTA6_VEHICLE_HISTORY_KINDS,
  saveGta6Progress,
  type Gta6Progress,
  type Gta6Storage,
} from "./gta6-progress";

const required = z.string().trim().min(1);
const date = z.iso.datetime({ offset: true });
const amount = z.number().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
function uniqueIds(rows: { id: string }[]) {
  return new Set(rows.map((row) => row.id)).size === rows.length;
}

// Imports must pass in full. The tolerant loader would silently drop bad rows.
const progressSchema = z.strictObject({
  updatedAt: date,
  storyPercent: z.int().min(0).max(100),
  money: amount,
  moneyLog: z
    .array(z.strictObject({ date, amount: amount.refine((n) => n !== 0), reason: required }))
    .max(100),
  missions: z
    .array(z.strictObject({ id: required, title: required, chapter: required, done: z.boolean() }))
    .refine(uniqueIds),
  garage: z
    .array(
      z.strictObject({
        id: required,
        name: required,
        className: z.enum(GTA6_VEHICLE_CLASSES),
        purchasePrice: amount.nonnegative(),
        purchaseDate: date,
        tuningDone: z
          .array(z.enum(GTA6_TUNING_AREAS))
          .refine((items) => new Set(items).size === items.length),
        history: z
          .array(z.strictObject({ date, kind: z.enum(GTA6_VEHICLE_HISTORY_KINDS), note: required }))
          .max(100),
      }),
    )
    .refine(uniqueIds),
  collectibles: z
    .array(z.strictObject({ id: required, name: required, category: required, found: z.boolean() }))
    .refine(uniqueIds),
  markers: z
    .array(
      z.strictObject({
        id: required,
        label: required,
        category: required,
        note: z.string().trim(),
        region: z.string().trim().min(1).optional(),
      }),
    )
    .refine(uniqueIds),
  // Exporte vor dem 28.12.2026 kennen die Spiellisten noch nicht.
  guide: z
    .strictObject({
      missions: z.array(required),
      trophies: z.array(required),
      counts: z.record(required, z.int().nonnegative()),
      vehicles: z.array(required),
      spoilers: z.boolean(),
    })
    .default(createGta6Guide)
    .transform(normalizeGta6Guide),
});

export const GTA6_IMPORT_LIMIT = 1_000_000;
export function parseGta6Import(json: string): Gta6Progress {
  if (json.length > GTA6_IMPORT_LIMIT)
    throw new Error("Der Spielstand ist zu groß (maximal 1 Million Zeichen).");
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(
      "Das ist kein vollständiger Spielstand. Bitte den ganzen kopierten Text einfügen.",
    );
  }
  const result = progressSchema.safeParse(data);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join(".");
    throw new Error(
      field
        ? `Ungültiger Spielstand. Bitte „${field}“ prüfen.`
        : "Kein gültiger GTA-VI-Spielstand.",
    );
  }
  return result.data;
}

export function confirmGta6Import(
  storage: Gta6Storage | null,
  current: Gta6Progress,
  json: string,
): Gta6Progress {
  const next = parseGta6Import(json);
  if (!isGta6AccountStorage(storage) || storage.blocked?.())
    throw new Error("Lokaler Speicher nicht verfügbar. Import abgebrochen.");
  const backup = JSON.stringify(current);
  const persisted = storage.getItem(GTA6_PROGRESS_STORAGE_KEY);
  // Compare schema-ordered fields even when the clipboard export used another key order.
  if (
    persisted !== null &&
    persisted !== backup &&
    JSON.stringify(parseGta6Import(persisted)) !== JSON.stringify(parseGta6Import(backup))
  )
    throw new Error(
      "Der gespeicherte Spielstand hat sich geändert. Bitte vor dem Import neu laden.",
    );
  try {
    parseGta6Import(backup);
    storage.setItem(GTA6_BACKUP_STORAGE_KEY, backup);
    if (storage.getItem(GTA6_BACKUP_STORAGE_KEY) !== backup) throw new Error();
  } catch {
    throw new Error("Sicherung fehlgeschlagen. Der Spielstand bleibt unverändert.");
  }
  if (!saveGta6Progress(storage, next))
    throw new Error("Import konnte nicht gespeichert werden. Der Spielstand bleibt unverändert.");
  return next;
}
