import { scopedStorageKey } from "../integrations/supabase/backendScope";

/** Explicit, device-local choices only. Never inferred from private app contents. */
export const MARKETPLACE_INTERESTS = [
  {
    id: "fitness",
    label: "Fitness & Sport",
    apps: [
      "alo-health-app",
      "alo-training",
      "alo-smart-coach",
      "alo-sports",
      "alo-football",
      "alo-health-overview",
      "alo-training-programs",
      "alo-calisthenics",
      "alo-running",
      "alo-season",
      "alo-battle",
      "alo-battle-league",
      "alo-leaderboard",
    ],
  },
  {
    id: "games",
    label: "Spiele",
    apps: ["alo-grid-defense", "alo-kupferkern", "alo-neon-starfighter"],
  },
  {
    id: "organize",
    label: "Organisation",
    apps: [
      "alo-alarm",
      "alo-today",
      "alo-quick-search",
      "alo-quick-save",
      "alo-collections",
      "alo-shortcuts",
      "alo-workspace-tools",
    ],
  },
  {
    id: "connect",
    label: "KI & Kontakte",
    apps: ["alo-mira", "alo-nexus-chat", "alo-postfach", "alo-clubs"],
  },
] as const;
export type MarketplaceInterest = (typeof MARKETPLACE_INTERESTS)[number]["id"];
const isInterest = (value: unknown): value is MarketplaceInterest =>
  typeof value === "string" && MARKETPLACE_INTERESTS.some((entry) => entry.id === value);

export function normalizeMarketplaceInterests(value: unknown): MarketplaceInterest[] {
  return Array.isArray(value)
    ? MARKETPLACE_INTERESTS.map((entry) => entry.id).filter((id) => value.includes(id))
    : [];
}

export function marketplaceInterestsKey(userId: string): string {
  return scopedStorageKey("alo-marketplace-interests-v1", userId);
}

type Store = Pick<Storage, "getItem" | "setItem">;
export function readMarketplaceInterests(
  storage: Pick<Storage, "getItem"> | null,
  userId: string | null,
): MarketplaceInterest[] {
  if (!storage || !userId?.trim()) return [];
  try {
    const raw = storage.getItem(marketplaceInterestsKey(userId));
    return raw && raw.length <= 512 ? normalizeMarketplaceInterests(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}
export function writeMarketplaceInterests(
  storage: Store | null,
  userId: string | null,
  values: readonly MarketplaceInterest[],
): boolean {
  if (!storage || !userId?.trim() || values.some((value) => !isInterest(value))) return false;
  try {
    storage.setItem(
      marketplaceInterestsKey(userId),
      JSON.stringify(normalizeMarketplaceInterests(values)),
    );
    return true;
  } catch {
    return false;
  }
}
export function toggleMarketplaceInterest(
  values: readonly MarketplaceInterest[],
  id: MarketplaceInterest,
): MarketplaceInterest[] {
  return normalizeMarketplaceInterests(
    values.includes(id) ? values.filter((value) => value !== id) : [...values, id],
  );
}
export function getInterestRecommendations<T extends { id: string }>(
  available: readonly T[],
  interests: readonly MarketplaceInterest[],
): T[] {
  const selected = normalizeMarketplaceInterests(interests);
  const knownIds = new Set<string>();
  for (const interest of MARKETPLACE_INTERESTS) {
    if (selected.includes(interest.id)) interest.apps.forEach((id) => knownIds.add(id));
  }
  return available.filter((app) => knownIds.has(app.id));
}
