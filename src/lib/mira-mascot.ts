import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const MIRA_MASCOTS = [
  { id: "pixel", label: "Pixel", description: "Blau · Antenne" },
  { id: "orbit", label: "Orbit", description: "Türkis · Kopfhörer" },
  { id: "nova", label: "Nova", description: "Indigo · Raumfahrer" },
  { id: "mochi", label: "Mochi", description: "Rosa · Kätzchen" },
  { id: "koa", label: "Koa", description: "Grau · Koala" },
  { id: "pip", label: "Pip", description: "Blau · Pinguin" },
  { id: "flux", label: "Flux", description: "Orange · Flamme" },
  { id: "axel", label: "Axel", description: "Rosa · Axolotl" },
  { id: "terra", label: "Terra", description: "Grün · Waldgeist" },
  { id: "luna", label: "Luna", description: "Lila · Eule" },
  { id: "drako", label: "Drako", description: "Türkis · Drache" },
] as const;

export type MiraMascotId = (typeof MIRA_MASCOTS)[number]["id"];
/** The first three are drawn in pixels, everyone who joined later is drawn softly. */
export type SoftPetId = Exclude<MiraMascotId, "pixel" | "orbit" | "nova">;
export const isSoftPet = (id: MiraMascotId): id is SoftPetId =>
  id !== "pixel" && id !== "orbit" && id !== "nova";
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

export const MIRA_PET_NAME_MAX = 24;

/** A cosmetic label for this pet only. Never transmitted to a model or backend. */
export function normalizeMiraPetName(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? " " : character;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MIRA_PET_NAME_MAX);
}

export function miraPetNameKey(preferenceKey: string, mascot: MiraMascotId): string {
  return `${preferenceKey}:pet-name:${mascot}`;
}

export function readMiraPetName(
  storage: Pick<Storage, "getItem">,
  key: string,
  mascot: MiraMascotId,
): string {
  return normalizeMiraPetName(storage.getItem(miraPetNameKey(key, mascot)));
}

export function saveMiraPetName(
  storage: Pick<Storage, "setItem">,
  key: string,
  mascot: MiraMascotId,
  name: string,
): string {
  if (!isMiraMascotId(mascot)) throw new Error("Unbekanntes Alo Pet");
  const normalized = normalizeMiraPetName(name);
  storage.setItem(miraPetNameKey(key, mascot), normalized);
  return normalized;
}
