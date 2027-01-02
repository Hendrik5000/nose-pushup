import { trainingAction } from "./native-training-action.ts";
import { spotlightMiraQuery } from "./spotlight-mira-draft.ts";

export const SPOTLIGHT_AREAS = [
  ["all", "Alle"],
  ["training", "Training"],
  ["mira", "Mira"],
  ["nexus", "Nexus"],
  ["alo", "Alo"],
] as const;
export type SpotlightArea = (typeof SPOTLIGHT_AREAS)[number][0];

// Only real Library/Shell route IDs, not web search categories or private entities.
const routeAreas = new Map<string, Exclude<SpotlightArea, "all">>([
  ["Training", "training"],
  ["Health", "training"],
  ["Übungen", "training"],
  ["Programme", "training"],
  ["Rangliste", "training"],
  ["Clubs", "training"],
  ["Mira", "mira"],
  ["Nexus", "nexus"],
  ["Postfach", "nexus"],
  ["Alo News", "alo"],
  ["Spiele", "alo"],
  ["Dashboard", "alo"],
  ["Werkzeuge", "alo"],
  ["Wecker", "alo"],
  ["Marketplace", "alo"],
  ["Einstellungen", "alo"],
]);

/** Filters already-matched catalogue results. It never searches private content. */
export function spotlightAreaHits<T extends { id: string }>(
  results: readonly T[],
  area: SpotlightArea,
): T[] {
  return results.filter((result) => {
    const found = routeAreas.get(result.id);
    return found !== undefined && (area === "all" || found === area);
  });
}

type RouteAction = {
  tool?: string;
  alarmTime?: string;
  id: string;
  route: "Übungen" | "Programme" | "Nexus" | "Werkzeuge" | "Wecker";
  label: string;
  detail: string;
};
const exercises: RouteAction = {
  id: "choose-exercise",
  route: "Übungen",
  label: "Übungen auswählen",
  detail: "Du entscheidest selbst, welches Training startet.",
};
const programmes: RouteAction = {
  id: "choose-programme",
  route: "Programme",
  label: "Trainingsprogramme ansehen",
  detail: "Öffnet die Programmübersicht.",
};
const tools: RouteAction = {
  id: "choose-tools",
  route: "Werkzeuge",
  label: "Werkzeuge öffnen",
  detail: "Öffnet den Werkzeugkatalog mit dem tatsächlichen Android-Verfügbarkeitsstatus.",
};
const nexus: RouteAction = {
  id: "choose-chat",
  route: "Nexus",
  label: "Kontakte & Chats öffnen",
  detail: "Du wählst zuerst den Kontakt und sendest selbst.",
};

/** Recognizes only one explicit clock-time phrase. No inferred time or auto-scheduling. */
export function spotlightAlarmTime(query: unknown): string | null {
  const clean = spotlightMiraQuery(query);
  if (!clean) return null;
  const match = /^wecker(?: um)? ([0-9]{1,2}):([0-9]{2})(?: uhr)?$/i.exec(clean);
  if (!match) return null;
  const hour = Number(match[1]),
    minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
}

/** Explicit local navigation suggestions, restricted to available Native catalog routes.
 * No workout, chat, provider or content search is started by this resolver.
 */
export function spotlightRouteActions(
  query: unknown,
  availableRoutes: readonly string[],
): RouteAction[] {
  const clean = spotlightMiraQuery(query);
  if (!clean) return [];
  const text = clean.toLocaleLowerCase("de-DE");
  const training = trainingAction(clean, true);
  const alarmTime = spotlightAlarmTime(clean);
  let proposed: RouteAction[] = [];
  if (alarmTime)
    proposed = [
      {
        id: "prepare-alarm",
        route: "Wecker",
        alarmTime,
        label: "Weckzeit " + alarmTime + " vorbereiten",
        detail: "Öffnet nur einen Entwurf. Du entscheidest über das Speichern und die Android-Uhr.",
      },
    ];
  else if (training)
    proposed = [
      {
        id: "tool-" + training.id,
        route: "Werkzeuge",
        tool: training.id,
        label: training.label,
        detail: training.reply,
      },
    ];
  else if (/^(?:training(?: starten| öffnen)?|trainieren|workout(?: starten)?|sport)$/.test(text))
    proposed = [exercises, programmes];
  else if (
    /^(?:trainingsplan(?: erstellen| ansehen)?|training planen|trainingsprogramme?)$/.test(text)
  )
    proposed = [programmes];
  else if (/^(?:nachricht schreiben|neuer chat|chat starten|freund kontaktieren)$/.test(text))
    proposed = [nexus];
  else if (/^(?:werkzeuge|tools)(?: öffnen| suchen)?$/.test(text)) proposed = [tools];
  return proposed.filter((action) => availableRoutes.includes(action.route));
}
