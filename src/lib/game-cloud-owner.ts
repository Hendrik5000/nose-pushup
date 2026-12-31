/** A save revision is only a compare-and-swap token, never a guess about a remote save. */
export function gameSaveRevision(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2_147_483_647
    ? value
    : null;
}
export function gameSaveKnownRevision(raw: string | null): number {
  return raw !== null && /^\d+$/.test(raw) ? (gameSaveRevision(Number(raw)) ?? 0) : 0;
}
export type GameCloudSaved = { revision: number; data: unknown; updated_at: string };
export function parseGameCloudRead(value: unknown): GameCloudSaved | false {
  if (!Array.isArray(value) || value.length > 1) throw Error("Ungültiger Kontospielstand.");
  if (!value.length) return false;
  const row: unknown = value[0];
  if (!row || typeof row !== "object" || Array.isArray(row))
    throw Error("Ungültiger Kontospielstand.");
  const saved = row as Record<string, unknown>;
  const revision = gameSaveRevision(saved.revision);
  if (
    !revision ||
    !Object.hasOwn(saved, "data") ||
    typeof saved.updated_at !== "string" ||
    !Number.isFinite(Date.parse(saved.updated_at))
  )
    throw Error("Ungültiger Kontospielstand.");
  return { revision, data: saved.data, updated_at: saved.updated_at };
}
/** Both the pre-request and post-response lease must remain valid. */
export async function guardedGameCloudCall<T>(
  current: () => boolean,
  call: () => Promise<T>,
): Promise<T> {
  if (!current()) throw Error("Konto hat gewechselt.");
  const result = await call();
  if (!current()) throw Error("Konto hat gewechselt.");
  return result;
}
