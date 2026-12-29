import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import type { LocalMessage } from "./local-chat";
export type FavoriteTarget = { kind: "room" | "dm"; id: string };
export type NexusMessageFavorite = FavoriteTarget & { messageId: string };
export const NEXUS_FAVORITES_CHANGED = "alo-nexus-message-favorites-changed";
export const nexusFavoritesKey = (owner: string) =>
  scopedStorageKey("alo-nexus-message-favorites", owner);
const validId = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 160;
function matches(
  message: Pick<LocalMessage, "room_id" | "conversation_id">,
  target: FavoriteTarget,
) {
  return target.kind === "room"
    ? message.room_id === target.id && message.conversation_id === null
    : message.conversation_id === target.id && message.room_id === null;
}
function assertOwner(owner: string, epoch: number) {
  if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte Chat erneut öffnen.");
}
function validRef(x: unknown): x is NexusMessageFavorite {
  if (!x || typeof x !== "object") return false;
  const ref = x as Partial<NexusMessageFavorite>;
  return (ref.kind === "room" || ref.kind === "dm") && validId(ref.id) && validId(ref.messageId);
}
const keyOf = (ref: NexusMessageFavorite) => JSON.stringify([ref.kind, ref.id, ref.messageId]);
export function readNexusFavorites(owner: string, epoch: number): NexusMessageFavorite[] {
  assertOwner(owner, epoch);
  const raw: unknown = JSON.parse(window.localStorage.getItem(nexusFavoritesKey(owner)) ?? "[]");
  if (
    !Array.isArray(raw) ||
    raw.length > 200 ||
    !raw.every(validRef) ||
    new Set(raw.map(keyOf)).size !== raw.length
  )
    throw Error("Favoriten nicht lesbar. Vorhandene Daten bleiben erhalten.");
  return raw;
}
export function favoriteForMessage(
  message: Pick<LocalMessage, "id" | "room_id" | "conversation_id">,
): NexusMessageFavorite | null {
  if (!validId(message.id) || !!message.room_id === !!message.conversation_id) return null;
  const ref = {
    kind: message.room_id ? "room" : "dm",
    id: message.room_id ?? message.conversation_id,
    messageId: message.id,
  };
  return validRef(ref) ? ref : null;
}
export function favoritesForTarget(rows: readonly NexusMessageFavorite[], target: FavoriteTarget) {
  return rows.filter((ref) => ref.kind === target.kind && ref.id === target.id);
}
export function visibleFavoriteMessages<
  T extends Pick<LocalMessage, "id" | "room_id" | "conversation_id">,
>(rows: readonly NexusMessageFavorite[], target: FavoriteTarget, messages: readonly T[]): T[] {
  const ids = new Set(favoritesForTarget(rows, target).map((ref) => ref.messageId));
  return messages.filter((message) => matches(message, target) && ids.has(message.id));
}
/** Only identifier references, never text, names, file paths or copies of inaccessible messages. */
export function setNexusFavorite(
  owner: string,
  epoch: number,
  ref: NexusMessageFavorite,
  save: boolean,
) {
  const rows = readNexusFavorites(owner, epoch);
  if (!validRef(ref)) throw Error("Ungültige Nachrichtenreferenz.");
  const exists = rows.some((row) => keyOf(row) === keyOf(ref));
  if (exists === save) return rows;
  if (save && rows.length >= 200) throw Error("200 Nachrichtenfavoriten gespeichert.");
  const next = save
    ? [{ kind: ref.kind, id: ref.id, messageId: ref.messageId }, ...rows]
    : rows.filter((row) => keyOf(row) !== keyOf(ref));
  window.localStorage.setItem(nexusFavoritesKey(owner), JSON.stringify(next));
  window.dispatchEvent(new Event(NEXUS_FAVORITES_CHANGED));
  return next;
}
export function removeUnavailableNexusFavorites(
  owner: string,
  epoch: number,
  target: FavoriteTarget,
  messages: readonly Pick<LocalMessage, "id" | "room_id" | "conversation_id">[],
  complete: boolean,
) {
  if (!complete) throw Error("Nachrichtenverlauf noch nicht vollständig geladen.");
  const rows = readNexusFavorites(owner, epoch);
  const current = new Set(messages.filter((m) => matches(m, target)).map((m) => m.id));
  const next = rows.filter(
    (ref) => ref.kind !== target.kind || ref.id !== target.id || current.has(ref.messageId),
  );
  window.localStorage.setItem(nexusFavoritesKey(owner), JSON.stringify(next));
  window.dispatchEvent(new Event(NEXUS_FAVORITES_CHANGED));
  return next;
}
