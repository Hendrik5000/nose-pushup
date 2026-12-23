import { scopedStorageKey } from "../integrations/supabase/backendScope";
import {
  emptyGameExtras,
  emptyMarketplaceExtras,
  normalizeGameExtras,
  normalizeMarketplaceExtras,
  type GameExtrasStore,
  type MarketplaceExtrasStore,
  isValidGameExtras,
  isValidMarketplaceExtras,
} from "./extras-stores";

export type EngagementKind = "marketplace-extras" | "game-extras";
type EngagementStores = {
  "marketplace-extras": MarketplaceExtrasStore;
  "game-extras": GameExtrasStore;
};
export const PRIVATE_ENGAGEMENT_PREFIX = "alo-local:private-engagement";
export const engagementKinds: EngagementKind[] = ["marketplace-extras", "game-extras"];
export const engagementKey = (kind: EngagementKind, accountId: string) =>
  scopedStorageKey(PRIVATE_ENGAGEMENT_PREFIX, accountId) + ":" + kind;
type StorageLike = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function validEngagement(kind: EngagementKind, value: unknown): boolean {
  return kind === "game-extras" ? isValidGameExtras(value) : isValidMarketplaceExtras(value);
}
export function normalizeEngagement<K extends EngagementKind>(
  kind: K,
  value: unknown,
): EngagementStores[K] {
  return (
    kind === "game-extras" ? normalizeGameExtras(value) : normalizeMarketplaceExtras(value)
  ) as EngagementStores[K];
}
export function readEngagement<K extends EngagementKind>(
  kind: K,
  accountId: string | null,
  storage = browserStorage(),
): EngagementStores[K] {
  const fallback = () =>
    (kind === "game-extras" ? emptyGameExtras() : emptyMarketplaceExtras()) as EngagementStores[K];
  if (!accountId || !storage) return fallback();
  try {
    return normalizeEngagement(
      kind,
      JSON.parse(storage.getItem(engagementKey(kind, accountId)) ?? "null"),
    );
  } catch {
    return fallback();
  }
}
export function writeEngagement<K extends EngagementKind>(
  kind: K,
  accountId: string | null,
  value: EngagementStores[K],
  storage = browserStorage(),
): boolean {
  if (!accountId || !storage || !validEngagement(kind, value)) return false;
  try {
    storage.setItem(
      engagementKey(kind, accountId),
      JSON.stringify(normalizeEngagement(kind, value)),
    );
    return true;
  } catch {
    return false;
  }
}
export function hasLegacyEngagement(kind: EngagementKind, storage = browserStorage()): boolean {
  try {
    return storage?.getItem("alo-local:" + kind) != null;
  } catch {
    return false;
  }
}
