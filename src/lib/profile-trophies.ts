import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** What the profile shows of a chosen trophy, so that it needs no request of its own. */
export type TrophyCard = { id: string; title: string; icon: string };

const key = (owner: string) => scopedStorageKey("alo-trophies", owner) + ":cards";
const isCard = (value: unknown): value is TrophyCard => {
  const card = value as Partial<TrophyCard> | null;
  return !!card && [card.id, card.title, card.icon].every((part) => typeof part === "string");
};

export function readTrophyCards(owner: string): TrophyCard[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key(owner)) ?? "[]");
    return Array.isArray(list) ? list.filter(isCard).slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function saveTrophyCards(owner: string, cards: TrophyCard[]) {
  try {
    const kept = cards.slice(0, 3).map(({ id, title, icon }) => ({ id, title, icon }));
    localStorage.setItem(key(owner), JSON.stringify(kept));
  } catch {
    // The showcase itself still works; only the row in the profile stays as it was.
  }
}
