import { useEffect, type RefObject } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const KUPFERKERN_LEVELS = 60;
/** Best stars (1 to 3) per solved puzzle, by its number from 0. */
export type KupferkernProgress = Record<string, number>;

const key = (owner: string) => scopedStorageKey("alo-kupferkern-progress-v1", owner);
const isLevel = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < KUPFERKERN_LEVELS;
const isStars = (value: unknown): value is number => value === 1 || value === 2 || value === 3;

export function readKupferkernProgress(owner: string): KupferkernProgress {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key(owner)) ?? "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(([level, stars]) => isLevel(Number(level)) && isStars(stars)),
    );
  } catch {
    return {};
  }
}

/** Keeps the better result; a weaker second try never takes stars away. */
export function addKupferkernStars(owner: string, level: number, stars: number) {
  const progress = readKupferkernProgress(owner);
  if (stars <= (progress[level] ?? 0)) return;
  try {
    window.localStorage.setItem(key(owner), JSON.stringify({ ...progress, [level]: stars }));
  } catch {
    // A full or blocked storage only costs the memory, never the game.
  }
}

export type KupferkernMessage =
  { type: "ready" } | { type: "solved"; level: number; stars: number };

/** Only the sandboxed game itself may ask for stars or report them. */
export function readKupferkernMessage(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): KupferkernMessage | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return null;
  if (data.type === "alo:kupferkern:ready:v1") return { type: "ready" };
  if (data.type !== "alo:kupferkern:solved:v1" || !isLevel(data.level) || !isStars(data.stars))
    return null;
  return { type: "solved", level: data.level, stars: data.stars };
}

export function useKupferkernProgress(
  owner: string,
  active: boolean,
  frame: RefObject<HTMLIFrameElement | null>,
) {
  useEffect(() => {
    if (!active) return;
    const receive = (event: MessageEvent) => {
      const game = frame.current?.contentWindow ?? null;
      const message = readKupferkernMessage(event, game);
      if (message?.type === "solved") addKupferkernStars(owner, message.level, message.stars);
      if (message?.type === "ready")
        game?.postMessage(
          { type: "alo:kupferkern:progress:v1", solved: readKupferkernProgress(owner) },
          "*", // The sandboxed srcdoc has an opaque origin; this carries only stars.
        );
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [owner, active, frame]);
}
