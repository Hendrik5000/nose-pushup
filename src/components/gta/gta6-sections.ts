export const GTA6_SECTIONS = [
  { id: "home", label: "Start" },
  { id: "missions", label: "Story" },
  { id: "collections", label: "100 %" },
  { id: "trophies", label: "Trophäen" },
  { id: "garage", label: "Garage" },
  { id: "map", label: "Karte" },
  { id: "news", label: "Infos" },
  { id: "assistant", label: "Mira" },
] as const;

export type Gta6SectionId = (typeof GTA6_SECTIONS)[number]["id"];

export function gtaSection(hash: string): Gta6SectionId {
  const key =
    hash.startsWith("map?") && new URLSearchParams(hash.slice(4)).has("place") ? "map" : hash;
  return GTA6_SECTIONS.find((entry) => entry.id === key)?.id ?? "home";
}

/** Führt eine Änderung am lokalen Spielstand aus und stößt das Speichern an. */
export type Gta6Mutate = (
  fn: (progress: import("@/lib/gta6-progress").Gta6Progress) => void,
) => void;
