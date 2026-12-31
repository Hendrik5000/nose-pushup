/** How each prepared action looks: one shape for all of them. */
import {
  formatMiraActionAmount,
  formatMiraActionDate,
  miraEntryDestination,
} from "./mira-action-display";
import { MIRA_WORKOUTS, type MiraActionCard } from "./mira-action-cards";
import { ALO_TOOLS } from "./alo-tools";
import { ALO_TOOL_CATALOG } from "./alo-tool-catalog";
import type { AnyToolId } from "./tool-groups";
import { MOOD_LABELS } from "./extra-features";
import { formatDecimal, formatPlain } from "./format-number";
import { QUALITY_LABELS } from "./sleep-log";

export type MiraPlace =
  | { label: string; to: "/health" | "/alarm" }
  | { label: string; tab: "today" | "capture" | "personal-tools" }
  | { label: string; tool: AnyToolId };
export type MiraActionView = {
  icon:
    | "task"
    | "note"
    | "document"
    | "calendar"
    | "reminder"
    | "health"
    | "alarm"
    | "routine"
    | "workout"
    | "shopping"
    | "countdown"
    | "grade"
    | "cards"
    | "tool"
    | "bundle";
  kind: string;
  title: string;
  /** Numbers that deserve to be seen first. */
  values: { value: string; label: string }[];
  details: string[];
  place: MiraPlace;
  save: string;
};

const toolMetadata = (id: AnyToolId) => ALO_TOOL_CATALOG.find((entry) => entry.id === id)!;

const SHORT_DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export function formatDays(days: readonly number[]): string {
  const week = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (week.length === 7) return "Jeden Tag";
  if (week.join() === "1,2,3,4,5") return "Montag bis Freitag";
  if (week.join() === "6,0") return "Am Wochenende";
  return week.map((day) => SHORT_DAYS[day]).join(", ");
}
export function formatHours(hours: number): string {
  const minutes = Math.round((hours % 1) * 60);
  return [Math.floor(hours) && `${Math.floor(hours)} Std.`, minutes && `${minutes} Min.`]
    .filter(Boolean)
    .join(" ");
}
export function formatPause(seconds: number): string {
  if (seconds === 0) return "ohne Pause";
  return seconds % 60 || seconds < 60 ? `${seconds} s Pause` : `${seconds / 60} Min. Pause`;
}

type Shown = Exclude<MiraActionCard, { type: "startTour" | "showDayReport" }>;

export function viewMiraAction(card: Shown): MiraActionView {
  const today = { label: "Tagesübersicht", tab: "today" } as const;
  switch (card.type) {
    case "logHealth": {
      const values = [
        card.waterMl !== undefined && {
          value:
            card.waterMl < 1000
              ? `${card.waterMl} ml`
              : `${formatDecimal(card.waterMl / 1000, 2)} l`,
          label: "Wasser",
        },
        card.sleepHours !== undefined && { value: formatHours(card.sleepHours), label: "Schlaf" },
        card.sleepQuality !== undefined && {
          value: QUALITY_LABELS[card.sleepQuality],
          label: "Schlafgefühl",
        },
        card.mood !== undefined && { value: MOOD_LABELS[card.mood], label: "Stimmung" },
      ].filter((one) => one !== false);
      return {
        icon: "health",
        kind: "Werte",
        title: "Für heute eintragen",
        values,
        details: [],
        place: { label: "Health", to: "/health" },
        save: "Eintragen",
      };
    }
    case "setAlarm":
      return {
        icon: "alarm",
        kind: "Wecker",
        title: card.enabled ? "Wecker stellen" : "Wecker ausschalten",
        values: card.enabled ? [{ value: card.time!, label: "jeden Tag" }] : [],
        details: card.enabled ? ["Klingelt nur, solange Alo geöffnet ist."] : [],
        place: { label: "Wecker", to: "/alarm" },
        save: card.enabled ? "Wecker stellen" : "Ausschalten",
      };
    case "createRoutine":
      return {
        icon: "routine",
        kind: "Routine",
        title: card.name,
        values: [],
        details: [
          `${formatDays(card.days)}: Alo legt die Aufgabe an, sobald du die App öffnest.`,
          ...card.tasks.filter((task) => task !== card.name),
        ],
        place: today,
        save: "Routine anlegen",
      };
    case "startWorkout": {
      const plank = card.exerciseId === "plank";
      return {
        icon: "workout",
        kind: "Training",
        title: MIRA_WORKOUTS[card.exerciseId],
        values: [
          {
            value: card.sets > 1 ? `${card.sets} × ${card.reps}` : String(card.reps),
            label: plank ? "Sekunden" : "Wiederholungen",
          },
        ],
        details: card.restSeconds === undefined ? [] : [formatPause(card.restSeconds)],
        place: today,
        save: "Training öffnen",
      };
    }
    case "createCalendarEntry":
      return {
        icon: "calendar",
        kind: "Termin",
        title: card.title,
        values: [{ value: card.time, label: formatMiraActionDate(card.date) }],
        details: [],
        place: { label: "Kalender", tab: "today" },
        save: "Termin speichern",
      };
    case "saveReminder":
      return {
        icon: "reminder",
        kind: "Erinnerung",
        title: card.title,
        values: [{ value: card.time, label: formatMiraActionDate(card.date) }],
        details: [],
        place: today,
        save: "Erinnerung speichern",
      };
    case "addShopping":
      return {
        icon: "shopping",
        kind: "Einkauf",
        title: card.items.length === 1 ? card.items[0] : `${card.items.length} Dinge auf die Liste`,
        values: [],
        details: card.items.length === 1 ? [] : [card.items.join(", ")],
        place: { label: ALO_TOOLS.shopping.name, tool: "shopping" },
        save: "Auf die Liste",
      };
    case "addCountdown":
      return {
        icon: "countdown",
        kind: "Countdown",
        title: card.title,
        values: [{ value: formatMiraActionDate(card.date), label: "Datum" }],
        details: [],
        place: { label: ALO_TOOLS.countdown.name, tool: "countdown" },
        save: "Countdown starten",
      };
    case "addGrade":
      return {
        icon: "grade",
        kind: "Note",
        title: card.subject,
        values: [{ value: formatPlain(card.grade), label: "Note" }],
        details: [],
        place: { label: ALO_TOOLS.grades.name, tool: "grades" },
        save: "Note eintragen",
      };
    case "createCards":
      return {
        icon: "cards",
        kind: "Lernkarten",
        title: card.cards.length === 1 ? "1 Karte" : `${card.cards.length} Karten`,
        values: [],
        details: [
          `Stapel: ${card.deck}`,
          ...card.cards.slice(0, 3).map(({ front, back }) => `${front}: ${back}`),
          ...(card.cards.length > 3 ? [`und ${card.cards.length - 3} weitere`] : []),
        ],
        place: { label: "Lernkarten", tab: "personal-tools" },
        save: "Karten speichern",
      };
    case "openTool": {
      const entry = toolMetadata(card.tool);
      return {
        icon: "tool",
        kind: "Werkzeug",
        title: entry.title,
        values: [],
        details: [entry.description],
        place: { label: entry.title, tool: card.tool },
        save: "Öffnen",
      };
    }
    case "bundle":
      return {
        icon: "bundle",
        kind: "Mehrere Einträge",
        title: `${card.actions.length} Dinge vorbereitet`,
        values: [],
        details: [],
        place: today,
        save: "Alle speichern",
      };
    default: {
      const task = card.kind === "task";
      const name = task ? "Aufgabe" : card.kind === "note" ? "Notiz" : "Beleg";
      return {
        icon: card.kind,
        kind: name,
        title: card.title,
        values: [],
        details: [
          card.kind !== "document" && card.due && `Fällig: ${formatMiraActionDate(card.due)}`,
          card.kind === "document" &&
            card.documentDate &&
            `Datum: ${formatMiraActionDate(card.documentDate)}`,
          card.kind === "document" &&
            card.amount !== undefined &&
            card.currency &&
            `Betrag: ${formatMiraActionAmount(card.amount, card.currency)}`,
          card.kind === "document" && `Dokument: ${card.documentName}`,
          card.text !== card.title && card.text,
        ].filter((line): line is string => !!line),
        place: {
          label: miraEntryDestination(card.kind),
          tab: task ? "today" : "capture",
        },
        save: card.kind === "document" ? "Beleg als Notiz speichern" : `${name} speichern`,
      };
    }
  }
}

/** The sentence above a card that was prepared on the device. */
export function miraActionReply(card: MiraActionCard): string {
  if (card.type === "showDayReport")
    return "Wähle die lokalen Daten für deine Übersicht aus. Nichts wird an einen KI-Anbieter gesendet.";
  if (card.type === "startTour") return "Die Tour ist bereit.";
  if (card.type === "startWorkout") return "Dein Training ist vorbereitet.";
  if (card.type === "openTool") return `${toolMetadata(card.tool).title} ist bereit.`;
  if (card.type === "addShopping")
    return "Deine Einkaufsliste ist vorbereitet. Bestätige unten, um sie zu ergänzen.";
  if (card.type === "createCards")
    return "Deine Lernkarten sind vorbereitet. Schau sie kurz durch und bestätige unten.";
  if (card.type === "bundle")
    return `Ich habe ${card.actions.length} Dinge vorbereitet. Nimm weg, was nicht passt, und bestätige den Rest zusammen.`;
  if (card.type === "logHealth")
    return "Deine Werte sind vorbereitet. Bestätige unten, um sie einzutragen.";
  if (card.type === "setAlarm")
    return card.enabled
      ? "Dein Wecker ist vorbereitet. Bestätige unten, um ihn zu stellen."
      : "Bestätige unten, um den Wecker auszuschalten.";
  const name =
    card.type === "createRoutine"
      ? "Deine Routine"
      : card.type === "saveReminder"
        ? "Deine Erinnerung"
        : card.type === "createCalendarEntry"
          ? "Dein Termin"
          : card.type === "addCountdown"
            ? "Dein Countdown"
            : card.type === "addGrade"
              ? "Deine Note"
              : card.kind === "task"
                ? "Deine Aufgabe"
                : "Deine Notiz";
  const it = card.type === "createCalendarEntry" || card.type === "addCountdown" ? "ihn" : "sie";
  return `${name} ist vorbereitet. Bestätige unten, um ${it} zu speichern.`;
}
