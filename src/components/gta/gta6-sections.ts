export const GTA6_SECTIONS = [
  { id: "home", label: "Home" },
  { id: "garage", label: "Garage" },
  { id: "missions", label: "Missionen" },
  { id: "map", label: "Karte" },
  { id: "collections", label: "Sammlungen" },
  { id: "news", label: "News" },
  { id: "assistant", label: "KI-Assistent" },
] as const;

export type Gta6SectionId = (typeof GTA6_SECTIONS)[number]["id"];

/** Führt eine Änderung am lokalen Spielstand aus und stößt das Speichern an. */
export type Gta6Mutate = (
  fn: (progress: import("@/lib/gta6-progress").Gta6Progress) => void,
) => void;
