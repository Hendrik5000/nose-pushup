/**
 * Alo 1.220-1.223: Marketplace-Merkliste/-Nutzungszähler und Games-
 * Zuletzt-gespielt/Session-Zähler (alles gerätelokal, ehrlich gezählt).
 */

// ——— Marketplace (Alo 1.220 + 1.221) ———

export type MarketplaceExtrasStore = {
  watchlist: string[]; // App-Ids
  openCounts: Record<string, number>;
};

export const MAX_WATCHLIST = 20;
const MAX_IDS = 500;
const MAX_COUNT = 1_000_000;
function validId(id: string): boolean {
  return (
    id.length > 0 &&
    id.length <= 160 &&
    /^[a-zA-Z0-9_-]+$/.test(id) &&
    !Object.hasOwn(Object.prototype, id) &&
    id !== "prototype"
  );
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validCount(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}
function validDate(value: unknown): boolean {
  return (
    typeof value === "string" &&
    value.length <= 30 &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}
function validMap(value: unknown, validate: (v: unknown) => boolean): boolean {
  return (
    isRecord(value) &&
    Object.keys(value).length <= MAX_IDS &&
    Object.entries(value).every(([id, entry]) => validId(id) && validate(entry))
  );
}
export function isValidMarketplaceExtras(raw: unknown): boolean {
  return (
    isRecord(raw) &&
    Array.isArray(raw.watchlist) &&
    raw.watchlist.length <= MAX_WATCHLIST &&
    raw.watchlist.every((id) => typeof id === "string" && validId(id)) &&
    new Set(raw.watchlist).size === raw.watchlist.length &&
    validMap(raw.openCounts, validCount)
  );
}

export function emptyMarketplaceExtras(): MarketplaceExtrasStore {
  return { watchlist: [], openCounts: {} };
}

export function normalizeMarketplaceExtras(raw: unknown): MarketplaceExtrasStore {
  const store = emptyMarketplaceExtras();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<MarketplaceExtrasStore>;
  if (Array.isArray(candidate.watchlist)) {
    store.watchlist = [
      ...new Set(
        candidate.watchlist.filter((id): id is string => typeof id === "string" && validId(id)),
      ),
    ].slice(0, MAX_WATCHLIST);
  }
  if (isRecord(candidate.openCounts)) {
    for (const [id, n] of Object.entries(candidate.openCounts).slice(0, MAX_IDS)) {
      if (validId(id) && typeof n === "number" && Number.isInteger(n) && n >= 0) {
        store.openCounts[id] = Math.min(MAX_COUNT, n);
      }
    }
  }
  return store;
}

export function toggleWatchlist(
  store: MarketplaceExtrasStore,
  appId: string,
): MarketplaceExtrasStore | string {
  if (!validId(appId)) return "Ungültige App.";
  if (store.watchlist.includes(appId)) {
    return { ...store, watchlist: store.watchlist.filter((id) => id !== appId) };
  }
  if (store.watchlist.length >= MAX_WATCHLIST) {
    return `Maximal ${MAX_WATCHLIST} Apps auf der Merkliste`;
  }
  return { ...store, watchlist: [...store.watchlist, appId] };
}

export function isOnWatchlist(store: MarketplaceExtrasStore, appId: string): boolean {
  return store.watchlist.includes(appId);
}

/** Öffnungs-Zähler: wird von der echten Öffnungs-Aktion aufgerufen. */
export function countAppOpen(store: MarketplaceExtrasStore, appId: string): MarketplaceExtrasStore {
  if (
    !validId(appId) ||
    (!Object.hasOwn(store.openCounts, appId) && Object.keys(store.openCounts).length >= MAX_IDS)
  )
    return store;
  return {
    ...store,
    openCounts: {
      ...store.openCounts,
      [appId]: Math.min(MAX_COUNT, (store.openCounts[appId] ?? 0) + 1),
    },
  };
}

export function formatOpenCount(store: MarketplaceExtrasStore, appId: string): string | null {
  const n = store.openCounts[appId] ?? 0;
  if (n === 0) return null;
  return n === 1 ? "1× geöffnet" : `${n}× geöffnet`;
}

// ——— Games (Alo 1.222 + 1.223) ———

export type GameExtrasStore = {
  lastPlayed: Record<string, string>; // gameId -> ISO
  sessionCounts: Record<string, number>;
  favorites?: string[]; // Absent in older account-owned backups.
};

export function isValidGameExtras(raw: unknown): boolean {
  return (
    isRecord(raw) &&
    validMap(raw.lastPlayed, validDate) &&
    validMap(raw.sessionCounts, validCount) &&
    (raw.favorites === undefined ||
      (Array.isArray(raw.favorites) &&
        raw.favorites.length <= MAX_WATCHLIST &&
        raw.favorites.every((id) => typeof id === "string" && validId(id)) &&
        new Set(raw.favorites).size === raw.favorites.length))
  );
}
export function emptyGameExtras(): GameExtrasStore {
  return { lastPlayed: {}, sessionCounts: {} };
}

export function normalizeGameExtras(raw: unknown): GameExtrasStore {
  const store = emptyGameExtras();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<GameExtrasStore>;
  if (Array.isArray(candidate.favorites))
    store.favorites = [
      ...new Set(
        candidate.favorites.filter((id): id is string => typeof id === "string" && validId(id)),
      ),
    ].slice(0, MAX_WATCHLIST);
  if (isRecord(candidate.lastPlayed)) {
    for (const [id, iso] of Object.entries(candidate.lastPlayed).slice(0, MAX_IDS)) {
      if (validId(id) && typeof iso === "string" && validDate(iso)) {
        store.lastPlayed[id] = iso;
      }
    }
  }
  if (isRecord(candidate.sessionCounts)) {
    for (const [id, n] of Object.entries(candidate.sessionCounts).slice(0, MAX_IDS)) {
      if (validId(id) && typeof n === "number" && Number.isInteger(n) && n >= 0) {
        store.sessionCounts[id] = Math.min(MAX_COUNT, n);
      }
    }
  }
  return store;
}

/** Session-Start: zählt eine Session und setzt den letzten Spielzeitpunkt. */
export function startGameSession(
  store: GameExtrasStore,
  gameId: string,
  now: Date = new Date(),
): GameExtrasStore {
  if (
    !validId(gameId) ||
    !Number.isFinite(now.getTime()) ||
    (!Object.hasOwn(store.sessionCounts, gameId) &&
      Object.keys(store.sessionCounts).length >= MAX_IDS) ||
    (!Object.hasOwn(store.lastPlayed, gameId) && Object.keys(store.lastPlayed).length >= MAX_IDS)
  )
    return store;
  return {
    ...store,
    lastPlayed: { ...store.lastPlayed, [gameId]: now.toISOString() },
    sessionCounts: {
      ...store.sessionCounts,
      [gameId]: Math.min(MAX_COUNT, (store.sessionCounts[gameId] ?? 0) + 1),
    },
  };
}

const GAME_LABELS: Record<string, string> = {
  chess: "Schach",
  "grid-defense": "Grid Defense",
  "neon-starfighter": "Neon Starfighter",
  "neonhain-city-drive": "Neonhain City Drive",
  kupferkern: "Kupferkern",
};

export function formatLastPlayed(
  store: GameExtrasStore,
  gameId: string,
  now: Date = new Date(),
): string | null {
  const iso = store.lastPlayed[gameId];
  if (!iso) return null;
  const played = new Date(iso);
  if (Number.isNaN(played.getTime())) return null;
  const days = Math.max(0, Math.floor((now.getTime() - played.getTime()) / 86_400_000));
  const label = GAME_LABELS[gameId] ?? gameId;
  if (days === 0) return `${label}: heute gespielt`;
  if (days === 1) return `${label}: gestern gespielt`;
  return `${label}: vor ${days} Tagen`;
}

export function formatSessionCount(store: GameExtrasStore, gameId: string): string | null {
  const n = store.sessionCounts[gameId] ?? 0;
  if (n === 0) return null;
  return n === 1 ? "1 Session" : `${n} Sessions`;
}

/** Only reopen an available game with a real, recorded successful open. */
export function lastAvailableGame<T extends string>(
  store: GameExtrasStore,
  available: readonly T[],
  now = Date.now(),
): T | null {
  let latest: T | null = null;
  let latestAt = -Infinity;
  for (const id of available) {
    if (!Object.hasOwn(store.lastPlayed, id) || !(store.sessionCounts[id] > 0)) continue;
    const at = Date.parse(store.lastPlayed[id]);
    if (Number.isFinite(at) && at <= now && at > latestAt) {
      latest = id;
      latestAt = at;
    }
  }
  return latest;
}

export function toggleGameFavorite<T extends string>(
  store: GameExtrasStore,
  id: T,
  available: readonly T[],
): GameExtrasStore | null {
  if (!available.includes(id) || !validId(id)) return null;
  const favorites = normalizeGameExtras(store).favorites ?? [];
  const next = favorites.includes(id)
    ? favorites.filter((entry) => entry !== id)
    : [...favorites, id];
  if (next.length > MAX_WATCHLIST) return null;
  return { ...store, favorites: next };
}
