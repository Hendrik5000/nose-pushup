import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** Rings from the shop. The database keeps who owns one, the device which one is worn. */
const FRAMES = { frame_gold: "gold", frame_flame: "flame" } as const;
export type Frame = (typeof FRAMES)[keyof typeof FRAMES];

/** Colours from the shop. They are worn as the own accent colour, so there is one owner of it. */
const ACCENTS: Record<string, string> = { theme_neon: "#39ff6a", theme_sunset: "#ff8a4c" };

/** What Alo calls these things everywhere else. */
const NAMES: Record<string, string> = {
  theme_neon: "Neon-Farbe",
  theme_sunset: "Abendrot-Farbe",
  streak_freeze: "Serien-Schutz",
};

export const rewardName = ({ id, name }: { id: string; name: string }) =>
  Object.hasOwn(NAMES, id) ? NAMES[id] : name;
export const rewardFrame = (id: string): Frame | null =>
  Object.hasOwn(FRAMES, id) ? FRAMES[id as keyof typeof FRAMES] : null;
export const rewardAccent = (id: string): string | null =>
  Object.hasOwn(ACCENTS, id) ? ACCENTS[id] : null;

const place = (owner: string) => scopedStorageKey("alo-frame", owner);
const isFrame = (value: string | null): value is Frame => value === "gold" || value === "flame";

export function wornFrame(owner: string): Frame | null {
  try {
    const value = localStorage.getItem(place(owner));
    return isFrame(value) ? value : null;
  } catch {
    return null;
  }
}

/** Draws the ring of this account around its own picture; without an account there is none. */
export function showFrame(owner: string | null) {
  const frame = owner ? wornFrame(owner) : null;
  if (frame) document.documentElement.dataset.aloFrame = frame;
  else delete document.documentElement.dataset.aloFrame;
}

/** false when the device keeps nothing; then nothing changes either. */
export function wearFrame(owner: string, frame: Frame | null): boolean {
  try {
    if (frame) localStorage.setItem(place(owner), frame);
    else localStorage.removeItem(place(owner));
  } catch {
    return false;
  }
  showFrame(owner);
  return true;
}
