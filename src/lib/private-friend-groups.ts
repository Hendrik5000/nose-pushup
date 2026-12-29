import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
export type PrivateFriendGroup = { id: string; name: string; friendIds: string[] };
export type FriendGroupFilter = { owner: string; epoch: number; ids: readonly string[] } | null;
export const FRIEND_GROUPS_CHANGED = "alo-private-friend-groups-changed";
export const friendGroupsKey = (owner: string) =>
  scopedStorageKey("alo-private-friend-groups", owner);
const validName = (x: unknown): x is string =>
  typeof x === "string" &&
  x.trim().length > 0 &&
  x.trim().length <= 48 &&
  !([...x].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || /[<>]/.test(x));
const validId = (x: unknown): x is string =>
  typeof x === "string" && x.length > 0 && x.length <= 160;
const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("de-DE") === b.trim().toLocaleLowerCase("de-DE");
function requireOwner(owner: string, epoch: number) {
  if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte erneut öffnen.");
}
function validGroup(x: unknown): x is PrivateFriendGroup {
  if (!x || typeof x !== "object") return false;
  const g = x as Partial<PrivateFriendGroup>;
  return (
    validId(g.id) &&
    validName(g.name) &&
    Array.isArray(g.friendIds) &&
    g.friendIds.length <= 100 &&
    g.friendIds.every(validId) &&
    new Set(g.friendIds).size === g.friendIds.length
  );
}
export function readFriendGroups(owner: string, epoch: number): PrivateFriendGroup[] {
  requireOwner(owner, epoch);
  const raw: unknown = JSON.parse(window.localStorage.getItem(friendGroupsKey(owner)) ?? "[]");
  if (
    !Array.isArray(raw) ||
    raw.length > 30 ||
    !raw.every(validGroup) ||
    new Set(raw.map((g) => g.id)).size !== raw.length
  )
    throw Error("Freundesgruppen nicht lesbar. Vorhandene Daten bleiben unverändert.");
  return raw;
}
function write(owner: string, epoch: number, rows: PrivateFriendGroup[]) {
  requireOwner(owner, epoch);
  window.localStorage.setItem(friendGroupsKey(owner), JSON.stringify(rows));
  window.dispatchEvent(new Event(FRIEND_GROUPS_CHANGED));
  return rows;
}
/** Only the current confirmed friend IDs may be assigned. No names/profile data are stored. */
export function saveFriendGroup(
  owner: string,
  epoch: number,
  name: string,
  friendIds: readonly string[],
  confirmedIds: readonly string[],
  original?: PrivateFriendGroup,
) {
  const rows = readFriendGroups(owner, epoch);
  if (
    !validName(name) ||
    friendIds.length > 100 ||
    !friendIds.every((id) => validId(id) && confirmedIds.includes(id))
  )
    throw Error("Bitte Gruppennamen und bestätigte Freunde prüfen.");
  const current = original ? rows.find((g) => g.id === original.id) : null;
  if (original && JSON.stringify(current) !== JSON.stringify(original))
    throw Error("Gruppe wurde geändert. Bitte erneut öffnen.");
  if (rows.some((g) => g.id !== original?.id && same(g.name, name)))
    throw Error("Gruppenname existiert bereits.");
  if (!original && rows.length >= 30) throw Error("Höchstens 30 Gruppen.");
  const entry = {
    id: original?.id ?? crypto.randomUUID(),
    name: name.trim(),
    friendIds: [...new Set(friendIds)],
  };
  return write(
    owner,
    epoch,
    original ? rows.map((g) => (g.id === original.id ? entry : g)) : [entry, ...rows],
  );
}
export function removeFriendGroup(owner: string, epoch: number, original: PrivateFriendGroup) {
  const rows = readFriendGroups(owner, epoch);
  if (JSON.stringify(rows.find((g) => g.id === original.id)) !== JSON.stringify(original))
    throw Error("Gruppe wurde geändert. Bitte erneut öffnen.");
  return write(
    owner,
    epoch,
    rows.filter((g) => g.id !== original.id),
  );
}
/** Filters a current authoritative list, never resolves or exposes inaccessible profiles. */
export function filterConfirmedFriends<T extends { id: string }>(
  friends: readonly T[],
  owner: string,
  filter: FriendGroupFilter,
): T[] {
  if (
    !filter ||
    filter.owner !== owner ||
    getAloOwner() !== owner ||
    getAloOwnerEpoch() !== filter.epoch
  )
    return [...friends];
  return friends.filter((friend) => filter.ids.includes(friend.id));
}
