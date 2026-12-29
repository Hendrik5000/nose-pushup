import { gta6StoryWarnings } from "./gta6-guide";
import type { Gta6Progress } from "./gta6-progress";
import { GTA6_MISSABLES } from "./gta6-story";

export type Gta6MissableWarning = { id: string; title: string; detail: string };

/** Hinweise für die jetzige Stelle in der Story, dazu die Entwarnung für alles Übrige. */
export function activeGta6MissableWarnings(progress: Gta6Progress): Gta6MissableWarning[] {
  return [
    ...gta6StoryWarnings(progress).map((warning, index) => ({ id: `story-${index}`, ...warning })),
    {
      id: "completion",
      title: "100 % und Trophäen gehen immer",
      detail: `Dafür kannst du nichts verpassen, alles geht auch nach der Story. Nur ${GTA6_MISSABLES.length} kleine Zusatzaufträge verschwinden unterwegs.`,
    },
  ];
}

export type Gta6MissionGroup = {
  chapter: string;
  missions: Gta6Progress["missions"];
  open: number;
};

/** Eigene Ziele nach ihrem selbst gewählten Abschnitt. */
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
