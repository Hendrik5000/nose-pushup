import type { Gta6Progress } from "./gta6-progress";

/** Planungshilfen von Alo. Die Schwellen steuern nur die Anzeige im Hub. */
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
    title: "Einzigartige Fahrzeuge gesucht?",
    detail:
      "Im Hub sind keine dauerhaft verpassbaren Inhalte belegt. Notiere dir Fahrzeuge, die du noch finden möchtest.",
    threshold: null,
  },
  {
    id: "timed-events",
    title: "Aktivitäten planen",
    detail:
      "Halte eigene Beobachtungen zu Orten und Zeiten fest. Der Hub kennt keine bestätigten Zeitfenster.",
    threshold: null,
  },
  {
    id: "story-decisions",
    title: "Alo-Erinnerung ab 50 %",
    detail: "Welche Ziele sind dir noch wichtig? Ergänze deine Missionsliste.",
    threshold: 50,
  },
  {
    id: "endgame",
    title: "Alo-Erinnerung ab 85 %",
    detail:
      "Prüfe deine offenen Sammelobjekte und Nebenaktivitäten. Der Prozentwert sagt nichts über ihre Verfügbarkeit aus.",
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
