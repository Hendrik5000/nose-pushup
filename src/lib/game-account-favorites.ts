import { PRIVATE_GAME_IDS, type PrivateGameId } from "./private-game-policy";
import { emptyGameExtras, isValidGameExtras, type GameExtrasStore } from "./extras-stores";
import { engagementKey } from "./private-engagement";

export type GameFavoritePreference = PrivateGameId[];
const known = (value: unknown): value is PrivateGameId =>
  PRIVATE_GAME_IDS.some((game) => game === value);

export function validGameFavoritePreference(value: unknown): value is GameFavoritePreference {
  return (
    Array.isArray(value) &&
    value.length <= PRIVATE_GAME_IDS.length &&
    value.every(known) &&
    new Set(value).size === value.length
  );
}

function readExact(owner: string, storage: Pick<Storage, "getItem">): GameExtrasStore | null {
  if (!owner) throw Error("Ungültiges Spielkonto.");
  const raw = storage.getItem(engagementKey("game-extras", owner));
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!isValidGameExtras(parsed)) throw Error("Spielespeicher nicht lesbar.");
  return parsed as GameExtrasStore;
}

/** Missing favorites does not mean the user explicitly cleared their list.
 * Retired/unknown IDs stay local and are never uploaded. */
export function readGameFavoritePreference(
  owner: string,
  storage: Pick<Storage, "getItem">,
): GameFavoritePreference | null {
  const local = readExact(owner, storage);
  if (!local?.favorites) return null;
  return local.favorites.filter(known);
}

/** Only replace supported favorite IDs. Never normalize or rewrite session
 * counts, last played times, retired favorites or unknown future fields. */
export function applyGameFavoritePreference(
  owner: string,
  value: GameFavoritePreference,
  storage: Pick<Storage, "getItem" | "setItem">,
) {
  if (!validGameFavoritePreference(value)) throw Error("Ungültige Spielfavoriten.");
  const local = readExact(owner, storage) ?? emptyGameExtras();
  const next = {
    ...local,
    favorites: [...(local.favorites ?? []).filter((id) => !known(id)), ...value],
  };
  if (!isValidGameExtras(next))
    throw Error("Spielfavoriten konnten nicht sicher zusammengeführt werden.");
  storage.setItem(engagementKey("game-extras", owner), JSON.stringify(next));
}
