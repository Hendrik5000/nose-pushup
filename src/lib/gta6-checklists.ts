import type { Gta6Progress } from "./gta6-progress";

/** Hinweise auf Inhalte, die man in GTA VI dauerhaft verpassen kann. */
export type Gta6MissableWarning = {
  id: string;
  title: string;
  detail: string;
  /** Ab welchem Story-Fortschritt in Prozent der Hinweis aktiv erscheint (null = immer). */
  threshold: number | null;
};

export const GTA6_MISSABLE_WARNINGS: readonly Gta6MissableWarning[] = Object.freeze([
  {
    id: "unique-vehicles",
    title: "Einzigartige Fahrzeuge",
    detail:
      "Story- und Event-Fahrzeuge sind teils nur in einem bestimmten Abschnitt verfügbar. Lege vor Kapitelübergängen einen Spielstand an.",
    threshold: null,
  },
  {
    id: "timed-events",
    title: "Zeitlich begrenzte Events",
    detail:
      "Manche Aktivitäten sind an Wochentag oder Uhrzeit im Spiel gebunden. Prüfe vor dem Weiterspielen die Verfügbarkeit.",
    threshold: null,
  },
  {
    id: "story-decisions",
    title: "Story-Entscheidungen",
    detail:
      "Entscheidungen können Inhalte dauerhaft verschließen. Sichere vorher einen separaten Spielstand.",
    threshold: 50,
  },
  {
    id: "endgame",
    title: "Kurz vor dem Finale",
    detail:
      "Vor dem Finale offene Sammelobjekte und Nebenaktivitäten prüfen – danach sind manche nicht mehr erreichbar.",
    threshold: 85,
  },
]);

export function activeGta6MissableWarnings(progress: Gta6Progress): Gta6MissableWarning[] {
  return GTA6_MISSABLE_WARNINGS.filter(
    (warning) => warning.threshold === null || progress.storyPercent >= warning.threshold,
  );
}

export type Gta6MissionGroup = {
  chapter: string;
  missions: Gta6Progress["missions"];
  open: number;
};

export function groupGta6MissionsByChapter(progress: Gta6Progress): Gta6MissionGroup[] {
  const groups = new Map<string, Gta6Progress["missions"]>();
  for (const mission of progress.missions) {
    const list = groups.get(mission.chapter) ?? [];
    list.push(mission);
    groups.set(mission.chapter, list);
  }
  return Array.from(groups.entries())
    .map(([chapter, missions]) => ({
      chapter,
      missions,
      open: missions.filter((mission) => !mission.done).length,
    }))
    .sort((a, b) => a.chapter.localeCompare(b.chapter, "de"));
}
