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

export function emptyMarketplaceExtras(): MarketplaceExtrasStore {
  return { watchlist: [], openCounts: {} };
}

export function normalizeMarketplaceExtras(raw: unknown): MarketplaceExtrasStore {
  const store = emptyMarketplaceExtras();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<MarketplaceExtrasStore>;
  if (Array.isArray(candidate.watchlist)) {
    store.watchlist = candidate.watchlist
      .filter((id): id is string => typeof id === "string" && id.length > 0)
      .slice(0, MAX_WATCHLIST);
  }
  if (typeof candidate.openCounts === "object" && candidate.openCounts !== null) {
    for (const [id, n] of Object.entries(candidate.openCounts)) {
      if (
        typeof id === "string" &&
        id.length > 0 &&
        typeof n === "number" &&
        Number.isInteger(n) &&
        n >= 0
      ) {
        store.openCounts[id] = Math.min(1_000_000, n);
      }
    }
  }
  return store;
}

export function toggleWatchlist(
  store: MarketplaceExtrasStore,
  appId: string,
): MarketplaceExtrasStore | string {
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
  return {
    ...store,
    openCounts: { ...store.openCounts, [appId]: (store.openCounts[appId] ?? 0) + 1 },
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
};

export function emptyGameExtras(): GameExtrasStore {
  return { lastPlayed: {}, sessionCounts: {} };
}

export function normalizeGameExtras(raw: unknown): GameExtrasStore {
  const store = emptyGameExtras();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<GameExtrasStore>;
  if (typeof candidate.lastPlayed === "object" && candidate.lastPlayed !== null) {
    for (const [id, iso] of Object.entries(candidate.lastPlayed)) {
      if (typeof id === "string" && id.length > 0 && typeof iso === "string" && iso.length > 0) {
        store.lastPlayed[id] = iso;
      }
    }
  }
  if (typeof candidate.sessionCounts === "object" && candidate.sessionCounts !== null) {
    for (const [id, n] of Object.entries(candidate.sessionCounts)) {
      if (
        typeof id === "string" &&
        id.length > 0 &&
        typeof n === "number" &&
        Number.isInteger(n) &&
        n >= 0
      ) {
        store.sessionCounts[id] = Math.min(1_000_000, n);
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
  return {
    lastPlayed: { ...store.lastPlayed, [gameId]: now.toISOString() },
    sessionCounts: { ...store.sessionCounts, [gameId]: (store.sessionCounts[gameId] ?? 0) + 1 },
  };
}

const GAME_LABELS: Record<string, string> = {
  chess: "Schach",
  "grid-defense": "Grid Defense",
  "neon-starfighter": "Neon Starfighter",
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
  const days = Math.floor((now.getTime() - played.getTime()) / 86_400_000);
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
