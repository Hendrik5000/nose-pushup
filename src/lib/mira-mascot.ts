import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const MIRA_MASCOTS = [
  { id: "pixel", label: "Pixel", description: "Blau · Antenne" },
  { id: "orbit", label: "Orbit", description: "Türkis · Kopfhörer" },
  { id: "nova", label: "Nova", description: "Indigo · Raumfahrer" },
] as const;

export type MiraMascotId = (typeof MIRA_MASCOTS)[number]["id"];
export type MiraMascotEmotion = "idle" | "thinking" | "happy" | "sad";

export const MIRA_MASCOT_EMOTIONS = [
  { id: "idle", label: "Entspannt" },
  { id: "thinking", label: "Denkt nach" },
  { id: "happy", label: "Fröhlich" },
  { id: "sad", label: "Besorgt" },
] as const satisfies readonly { id: MiraMascotEmotion; label: string }[];

export const DEFAULT_MIRA_MASCOT: MiraMascotId = "pixel";

export function isMiraMascotId(value: unknown): value is MiraMascotId {
  return MIRA_MASCOTS.some((mascot) => mascot.id === value);
}

export function miraMascotStorageKey(userId: string): string {
  return scopedStorageKey("alo-mira-mascot", userId);
}

export function readMiraMascotChoice(storage: Pick<Storage, "getItem">, key: string): MiraMascotId {
  const value = storage.getItem(key);
  return isMiraMascotId(value) ? value : DEFAULT_MIRA_MASCOT;
}

export function saveMiraMascotChoice(
  storage: Pick<Storage, "setItem">,
  key: string,
  mascot: MiraMascotId,
): void {
  if (!isMiraMascotId(mascot)) throw new Error("Unbekanntes Maskottchen");
  storage.setItem(key, mascot);
}

/** Coarse, local UI states only. Never infer the person's mood from their messages. */
export function miraMascotEmotion(input: {
  loading: boolean;
  error: boolean;
  replyReady: boolean;
}): MiraMascotEmotion {
  return input.loading ? "thinking" : input.error ? "sad" : input.replyReady ? "happy" : "idle";
}
