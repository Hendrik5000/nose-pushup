/** Versionierte, streng validierte Aktionskarten, die Mira im Chat vorschlagen darf. */

import { getAloOwner, getAloOwnerEpoch, putAlo, type AloRecord } from "./alo-store";
import { isAloTool } from "./alo-tools";
import { isKnownTool, TOOL_GROUPS, type AnyToolId } from "./tool-groups";
import { parseMiraCommand, MAX_BUNDLE } from "./mira-command";
import { ALL_TUTORIALS } from "./tutorials";
import { isValidAlarmTime } from "./alarm";
import { MAX_ROUTINE_STEPS } from "./alo-routines";
import {
  isMiraReminderCommand,
  parseMiraReminderCommand,
  validateMiraReminder,
  type MiraReminderDraft,
} from "./mira-reminder";
import { parseMiraDayCommand, validateMiraDayDate, type MiraDayMode } from "./mira-day-report";
import {
  calendarDate,
  isCalendarCommand,
  parseCalendarCommand,
  validateCalendarDraft,
  type CalendarDraft,
} from "./alo-calendar";

export const MIRA_ACTION_SCHEMA_VERSION = 1 as const;
export const MIRA_ACTION_MAX_TEXT = 600;

export type MiraEntryActionCard = {
  type: "createAloEntry";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  kind: "task" | "note";
  title: string;
  text: string;
  due?: string;
};

export type MiraDocumentActionCard = {
  type: "saveDocument";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  kind: "document";
  title: string;
  text: string;
  documentName: string;
  documentDate?: string;
  amount?: number;
  currency?: string;
};

export type MiraTourActionCard = {
  type: "startTour";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  tutorialId: string;
};

export type MiraCalendarActionCard = CalendarDraft & {
  type: "createCalendarEntry";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
};
export type MiraDayActionCard = {
  type: "showDayReport";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  mode: MiraDayMode;
  date: string;
};

export type MiraReminderActionCard = MiraReminderDraft & {
  type: "saveReminder";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
};
/** Values for today; only what was said is there. */
export type MiraHealthActionCard = {
  type: "logHealth";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  waterMl?: number;
  sleepHours?: number;
  sleepQuality?: Rating;
  mood?: Rating;
};
type Rating = 1 | 2 | 3 | 4 | 5;
export const MIRA_WORKOUTS = {
  pushup: "Liegestütze",
  situp: "Sit-ups",
  squat: "Kniebeugen",
  plank: "Plank",
  burpee: "Burpees",
} as const;
export type MiraWorkoutActionCard = {
  type: "startWorkout";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  exerciseId: keyof typeof MIRA_WORKOUTS;
  sets: number;
  /** Seconds for the plank. */
  reps: number;
  restSeconds?: number;
};
export type MiraAlarmActionCard = {
  type: "setAlarm";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  enabled: boolean;
  time?: string;
};
export type MiraRoutineActionCard = {
  type: "createRoutine";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  name: string;
  /** 0 is Sunday. */
  days: number[];
  tasks: string[];
};
export type MiraShoppingActionCard = {
  type: "addShopping";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  items: string[];
};
export type MiraCountdownActionCard = {
  type: "addCountdown";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  title: string;
  date: string;
};
export type MiraGradeActionCard = {
  type: "addGrade";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  subject: string;
  /** 1 is best, 6 is worst; "2+" is 1.75. */
  grade: number;
};
export type MiraCardsActionCard = {
  type: "createCards";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  deck: string;
  cards: { front: string; back: string }[];
};
/** Opens one of Alo's public built-in tools; nothing is saved. */
export type MiraToolActionCard = {
  type: "openTool";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  tool: AnyToolId;
  start?: string;
};
/** What one confirmation can write down on this device. */
export type MiraSavableCard =
  | MiraEntryActionCard
  | MiraDocumentActionCard
  | MiraCalendarActionCard
  | MiraReminderActionCard
  | MiraHealthActionCard
  | MiraAlarmActionCard
  | MiraRoutineActionCard
  | MiraShoppingActionCard
  | MiraCountdownActionCard
  | MiraGradeActionCard
  | MiraCardsActionCard;
export type MiraBundleActionCard = {
  type: "bundle";
  schemaVersion: typeof MIRA_ACTION_SCHEMA_VERSION;
  actions: MiraSavableCard[];
};
export type MiraActionCard =
  | MiraShoppingActionCard
  | MiraCountdownActionCard
  | MiraGradeActionCard
  | MiraCardsActionCard
  | MiraToolActionCard
  | MiraHealthActionCard
  | MiraWorkoutActionCard
  | MiraAlarmActionCard
  | MiraRoutineActionCard
  | MiraBundleActionCard
  | MiraEntryActionCard
  | MiraDocumentActionCard
  | MiraTourActionCard
  | MiraCalendarActionCard
  | MiraDayActionCard
  | MiraReminderActionCard;

const LOCAL_TASK_PREFIX =
  /^(?:(?:bitte )?(?:erstelle(?: mir)?|erzeuge|speichere|lege an) (?:eine )?aufgabe(?:\s*:\s*|\s+(?:namens|mit dem titel)\s+)|(?:please )?create (?:a )?task(?:\s*:\s*|\s+)|(?:aufgabe|task):[ ]*)/i;
const LOCAL_CALENDAR_PREFIX =
  /^(?:(?:bitte )?(?:erstelle|speichere) (?:einen )?termin\s*:\s*|(?:termin|event):\s*)/i;
const LOCAL_NOTE_PREFIX =
  /^(?:(?:bitte )?(?:notiere|schreib auf)(?:\s*:\s*|\s+)|(?:bitte )?(?:erstelle(?: mir)?|schreibe|speichere) (?:eine )?notiz(?:\s*:\s*|\s+(?:namens|mit dem titel)\s+)|(?:please )?(?:create|save) (?:a )?note(?:\s*:\s*|\s+)|(?:notiz|note):[ ]*)/i;

export function isLocalMiraEntryCommand(input: string): boolean {
  const text = input.trim();
  return isExplicitCommand(text) || parseLocalMiraEntry(text) !== null;
}

function isExplicitCommand(text: string): boolean {
  return (
    LOCAL_TASK_PREFIX.test(text) ||
    LOCAL_NOTE_PREFIX.test(text) ||
    isCalendarCommand(text) ||
    LOCAL_CALENDAR_PREFIX.test(text) ||
    isMiraReminderCommand(text) ||
    parseMiraDayCommand(text) !== null
  );
}

export function parseLocalMiraEntry(input: string): MiraActionCard | null {
  const source = input.trim();
  // What follows "Notiz:" is the person's own text, whatever it says.
  const own =
    LOCAL_TASK_PREFIX.test(source) || LOCAL_NOTE_PREFIX.test(source)
      ? parseExplicitEntry(source)
      : null;
  return own ?? parseMiraCommand(source, validateMiraActionCard, parseExplicitEntry);
}

function parseExplicitEntry(input: string): MiraActionCard | null {
  const source = input.trim();
  if (isMiraReminderCommand(source)) {
    const draft = parseMiraReminderCommand(source);
    return draft
      ? { ...draft, type: "saveReminder", schemaVersion: MIRA_ACTION_SCHEMA_VERSION }
      : null;
  }
  const mode = parseMiraDayCommand(source);
  if (mode)
    return {
      type: "showDayReport",
      schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
      mode,
      date: calendarDate(),
    };
  if (isCalendarCommand(source) || LOCAL_CALENDAR_PREFIX.test(source)) {
    const relative = LOCAL_CALENDAR_PREFIX.test(source)
      ? parseMiraReminderCommand("Erinnerung: " + source.replace(LOCAL_CALENDAR_PREFIX, ""))
      : null;
    const draft =
      parseCalendarCommand(source) ??
      (relative &&
        validateCalendarDraft({ title: relative.title, date: relative.date, time: relative.time }));
    return draft
      ? { ...draft, type: "createCalendarEntry", schemaVersion: MIRA_ACTION_SCHEMA_VERSION }
      : null;
  }
  if (LOCAL_TASK_PREFIX.test(source)) return parseLocalMiraTask(source);
  if (!LOCAL_NOTE_PREFIX.test(source)) return null;
  const text = source.replace(LOCAL_NOTE_PREFIX, "").trim();
  const title = text.length <= 80 ? text : text.slice(0, 79).trimEnd() + "…";
  const card = validateMiraActionCard({
    type: "createAloEntry",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    kind: "note",
    title,
    text,
  });
  return card?.type === "createAloEntry" && card.kind === "note" ? card : null;
}

/** Explicit local task requests need neither a model nor a network connection. */
export function parseLocalMiraTask(input: string): MiraEntryActionCard | null {
  const source = input.trim();
  if (!LOCAL_TASK_PREFIX.test(source)) return null;
  const body = source.replace(LOCAL_TASK_PREFIX, "").trim();
  const date = body.match(/^(.*?) +(?:bis|am|by|on) +(\d{4}-\d{2}-\d{2})$/i);
  const title = (date ? date[1] : body).trim();
  const candidate = validateMiraActionCard({
    type: "createAloEntry",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    kind: "task",
    title,
    text: title,
    ...(date ? { due: date[2] } : {}),
  });
  return candidate?.type === "createAloEntry" && candidate.kind === "task" ? candidate : null;
}

/** Nur endliche, versionierte Formen; alles andere wird verworfen statt geraten. */
export function validateMiraActionCard(value: unknown): MiraActionCard | null {
  if (!isRecord(value) || value.schemaVersion !== MIRA_ACTION_SCHEMA_VERSION) return null;
  if (value.type === "saveReminder") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "mode", "title", "date", "time"]))
      return null;
    const draft = validateMiraReminder(value);
    return draft
      ? { ...draft, type: "saveReminder", schemaVersion: MIRA_ACTION_SCHEMA_VERSION }
      : null;
  }
  if (value.type === "showDayReport") {
    if (
      !hasExactKeys(value, ["type", "schemaVersion", "mode", "date"]) ||
      !validateMiraDayDate(value.date) ||
      (value.mode !== "plan" && value.mode !== "morning" && value.mode !== "evening")
    )
      return null;
    return {
      type: "showDayReport",
      schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
      mode: value.mode,
      date: value.date,
    };
  }
  if (value.type === "createCalendarEntry") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "date", "time"])) return null;
    const draft = validateCalendarDraft(value);
    return draft
      ? { ...draft, type: "createCalendarEntry", schemaVersion: MIRA_ACTION_SCHEMA_VERSION }
      : null;
  }
  if (value.type === "createAloEntry") return validateEntryCard(value);
  if (value.type === "saveDocument") return validateDocumentCard(value);
  if (value.type === "startTour") return validateTourCard(value);
  if (value.type === "logHealth") return validateHealthCard(value);
  if (value.type === "startWorkout") return validateWorkoutCard(value);
  if (value.type === "setAlarm") return validateAlarmCard(value);
  if (value.type === "createRoutine") return validateRoutineCard(value);
  if (value.type === "addShopping") return validateShoppingCard(value);
  if (value.type === "addCountdown") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "title", "date"])) return null;
    const title = safeText(value.title, 80);
    const date = safeDueDate(value.date);
    return title && date
      ? { type: "addCountdown", schemaVersion: MIRA_ACTION_SCHEMA_VERSION, title, date }
      : null;
  }
  if (value.type === "addGrade") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "subject", "grade"])) return null;
    const subject = safeText(value.subject, 60);
    const { grade } = value;
    if (!subject || typeof grade !== "number" || !isWhole(grade * 100, 75, 600)) return null;
    return { type: "addGrade", schemaVersion: MIRA_ACTION_SCHEMA_VERSION, subject, grade };
  }
  if (value.type === "createCards") return validateCardsCard(value);
  if (value.type === "openTool") {
    if (!hasExactKeys(value, ["type", "schemaVersion", "tool"], ["start"])) return null;
    const start = value.start === undefined ? undefined : safeText(value.start, 40);
    if (!isKnownTool(value.tool) || start === null) return null;
    if (value.start !== undefined && !isAloTool(value.tool)) return null;
    return {
      type: "openTool",
      schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
      tool: value.tool,
      ...(start ? { start } : {}),
    };
  }
  if (value.type === "bundle") return validateBundleCard(value);
  return null;
}

const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function validateHealthCard(value: Record<string, unknown>): MiraHealthActionCard | null {
  const names = ["waterMl", "sleepHours", "sleepQuality", "mood"];
  if (!hasExactKeys(value, ["type", "schemaVersion"], names)) return null;
  const { waterMl, sleepHours, sleepQuality, mood } = value;
  if (!names.some((name) => value[name] !== undefined)) return null;
  if (waterMl !== undefined && !isWhole(waterMl, 10, 5000)) return null;
  if (sleepHours !== undefined) {
    if (typeof sleepHours !== "number" || !isWhole(sleepHours * 4, 1, 96)) return null;
  }
  if (sleepQuality !== undefined && !isWhole(sleepQuality, 1, 5)) return null;
  if (mood !== undefined && !isWhole(mood, 1, 5)) return null;
  return {
    type: "logHealth",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    ...(waterMl === undefined ? {} : { waterMl }),
    ...(sleepHours === undefined ? {} : { sleepHours }),
    ...(sleepQuality === undefined ? {} : { sleepQuality: sleepQuality as Rating }),
    ...(mood === undefined ? {} : { mood: mood as Rating }),
  };
}

function validateWorkoutCard(value: Record<string, unknown>): MiraWorkoutActionCard | null {
  if (
    !hasExactKeys(value, ["type", "schemaVersion", "exerciseId", "sets", "reps"], ["restSeconds"])
  )
    return null;
  const { exerciseId, sets, reps, restSeconds } = value;
  if (typeof exerciseId !== "string" || !Object.hasOwn(MIRA_WORKOUTS, exerciseId)) return null;
  // The same limits as the training screen, which would otherwise drop the plan.
  if (!isWhole(sets, 1, 20) || !isWhole(reps, 1, 100) || sets * reps > 1000) return null;
  if (restSeconds !== undefined && !isWhole(restSeconds, 0, 600)) return null;
  return {
    type: "startWorkout",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    exerciseId: exerciseId as MiraWorkoutActionCard["exerciseId"],
    sets,
    reps,
    ...(restSeconds === undefined ? {} : { restSeconds }),
  };
}

function validateAlarmCard(value: Record<string, unknown>): MiraAlarmActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "enabled"], ["time"])) return null;
  const { enabled, time } = value;
  if (typeof enabled !== "boolean" || (time !== undefined && !isValidAlarmTime(time))) return null;
  if (enabled && time === undefined) return null;
  return {
    type: "setAlarm",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    enabled,
    ...(time === undefined ? {} : { time }),
  };
}

function validateRoutineCard(value: Record<string, unknown>): MiraRoutineActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "name", "days", "tasks"])) return null;
  const name = safeText(value.name, 60);
  const { days, tasks } = value;
  if (!name || !Array.isArray(days) || !Array.isArray(tasks)) return null;
  if (!days.length || new Set(days).size !== days.length) return null;
  if (!days.every((day) => isWhole(day, 0, 6))) return null;
  if (!tasks.length || tasks.length > MAX_ROUTINE_STEPS) return null;
  const texts = tasks.map((task) => safeText(task, 200));
  if (!texts.every((text) => text !== null)) return null;
  return {
    type: "createRoutine",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    name,
    days,
    tasks: texts,
  };
}

function validateShoppingCard(value: Record<string, unknown>): MiraShoppingActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "items"])) return null;
  if (!Array.isArray(value.items) || !value.items.length || value.items.length > 30) return null;
  const items = value.items.map((item) => safeText(item, 80));
  if (!items.every((item) => item !== null)) return null;
  return { type: "addShopping", schemaVersion: MIRA_ACTION_SCHEMA_VERSION, items };
}
function validateCardsCard(value: Record<string, unknown>): MiraCardsActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "deck", "cards"])) return null;
  const deck = safeText(value.deck, 80);
  if (!deck || !Array.isArray(value.cards)) return null;
  if (!value.cards.length || value.cards.length > 30) return null;
  const cards: { front: string; back: string }[] = [];
  for (const card of value.cards) {
    if (!isRecord(card) || !hasExactKeys(card, ["front", "back"])) return null;
    const front = safeText(card.front, 300);
    const back = safeText(card.back, 600);
    if (!front || !back) return null;
    cards.push({ front, back });
  }
  return { type: "createCards", schemaVersion: MIRA_ACTION_SCHEMA_VERSION, deck, cards };
}
function isSavable(card: MiraActionCard | null): card is MiraSavableCard {
  return (
    !!card &&
    !["startTour", "showDayReport", "startWorkout", "openTool", "bundle"].includes(card.type) &&
    // Changing a reminder needs a choice between tasks first.
    !(card.type === "saveReminder" && card.mode === "change")
  );
}

function validateBundleCard(value: Record<string, unknown>): MiraBundleActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "actions"])) return null;
  if (!Array.isArray(value.actions)) return null;
  if (value.actions.length < 2 || value.actions.length > MAX_BUNDLE) return null;
  const actions = value.actions.map((action) => validateMiraActionCard(action));
  if (!actions.every(isSavable)) return null;
  return { type: "bundle", schemaVersion: MIRA_ACTION_SCHEMA_VERSION, actions };
}

function validateEntryCard(value: Record<string, unknown>): MiraEntryActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "kind", "title", "text"], ["due"]))
    return null;
  if (value.kind !== "task" && value.kind !== "note") return null;
  const title = safeText(value.title, 80);
  const text = safeText(value.text, MIRA_ACTION_MAX_TEXT);
  if (!title || !text) return null;
  if (value.due === undefined) {
    return {
      type: "createAloEntry",
      schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
      kind: value.kind,
      title,
      text,
    };
  }
  const due = safeDueDate(value.due);
  if (!due) return null;
  return {
    type: "createAloEntry",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    kind: value.kind,
    title,
    text,
    due,
  };
}

function validateDocumentCard(value: Record<string, unknown>): MiraDocumentActionCard | null {
  if (
    !hasExactKeys(
      value,
      ["type", "schemaVersion", "kind", "title", "text", "documentName"],
      ["documentDate", "amount", "currency"],
    )
  )
    return null;
  if (value.kind !== "document") return null;
  const title = safeText(value.title, 80);
  const text = safeText(value.text, MIRA_ACTION_MAX_TEXT);
  const documentName = safeText(value.documentName, 180);
  if (!title || !text || !documentName) return null;
  const card: MiraDocumentActionCard = {
    type: "saveDocument",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    kind: "document",
    title,
    text,
    documentName,
  };
  if (value.documentDate !== undefined) {
    const documentDate = safeDueDate(value.documentDate);
    if (!documentDate) return null;
    card.documentDate = documentDate;
  }
  if (value.amount !== undefined) {
    const amount = safeAmount(value.amount);
    if (amount === null) return null;
    card.amount = amount;
  }
  if (value.currency !== undefined) {
    const currency = safeCurrency(value.currency);
    if (!currency) return null;
    card.currency = currency;
  }
  if (card.amount !== undefined && card.currency === undefined) return null;
  return card;
}

function validateTourCard(value: Record<string, unknown>): MiraTourActionCard | null {
  if (!hasExactKeys(value, ["type", "schemaVersion", "tutorialId"])) return null;
  const tutorialId = safeText(value.tutorialId, 60);
  if (!tutorialId) return null;
  if (!ALL_TUTORIALS.some((tutorial) => tutorial.id === tutorialId)) return null;
  return {
    type: "startTour",
    schemaVersion: MIRA_ACTION_SCHEMA_VERSION,
    tutorialId,
  };
}

function safeAmount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value <= 0 || value > 1_000_000) return null;
  const cents = value * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-6) return null;
  return Math.round(cents) / 100;
}

function safeCurrency(value: unknown): string | null {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) return null;
  return value;
}

/**
 * Nur nach ausdruecklicher Freigabe: Kartenklick oder frisch abgeschickter,
 * lokal gepruefter Eintragsbefehl. Niemals aus Modellantworten oder beim Rendern.
 */
export function saveMiraActionEntry(
  action: MiraActionCard,
  userId: string,
  expectedEpoch = getAloOwnerEpoch(),
): AloRecord {
  if (!userId || getAloOwner() !== userId || expectedEpoch !== getAloOwnerEpoch())
    throw new Error("Bitte zuerst anmelden oder den Vorschlag erneut öffnen.");
  const validated = validateMiraActionCard(action);
  if (!validated) throw new Error("Ungültiger Vorschlag.");
  action = validated;
  if (action.type === "saveReminder") throw new Error("Erinnerungen werden separat bestätigt.");
  if (action.type === "showDayReport") throw new Error("Berichte schreiben keinen Eintrag.");
  if (action.type === "createCalendarEntry")
    throw new Error("Termine werden im persönlichen Kalender gespeichert.");
  if (action.type === "startTour") {
    throw new Error("Touren werden nicht gespeichert; sie starten nur per Klick im Chat.");
  }
  if (action.type !== "createAloEntry" && action.type !== "saveDocument")
    throw new Error("Dieser Vorschlag ist kein Eintrag.");
  if (action.kind === "document") {
    return putAlo(
      "capture",
      {
        title: action.title,
        text: formatMiraDocumentNote(action),
        url: "",
        area: "all",
        collectionId: "all",
        source: "Mira",
      },
      undefined,
      userId,
    );
  }
  const body: Record<string, unknown> =
    action.kind === "task"
      ? {
          title: action.title,
          text: action.text,
          done: false,
          source: "Mira",
          ...(action.due ? { due: action.due } : {}),
        }
      : {
          title: action.title,
          text: action.text,
          url: "",
          area: "all",
          collectionId: "all",
          source: "Mira",
        };
  return putAlo(action.kind === "task" ? "task" : "capture", body, undefined, userId);
}

export function formatMiraDocumentAmount(amount: number): string {
  const cents = Math.round(amount * 100);
  return (cents / 100).toFixed(2);
}

/** Belege landen als gewoehnliche Schnellablage-Notiz; die Fakten stehen strukturiert im Text. */
export function formatMiraDocumentNote(card: MiraDocumentActionCard): string {
  const lines = ["Beleg: " + card.title, "Dokument: " + card.documentName];
  if (card.documentDate) lines.push("Datum: " + card.documentDate);
  if (card.amount !== undefined) {
    lines.push("Betrag: " + formatMiraDocumentAmount(card.amount) + " " + (card.currency ?? ""));
  }
  lines.push("", card.text);
  return lines.join("\n");
}

export const MIRA_ACTION_INSTRUCTIONS = [
  "Aufgaben & Notizen (optional): Wenn die Nutzereingabe ausdruecklich darum bittet, etwas festzuhalten, zu erinnern, als Aufgabe oder Notiz zu speichern, fuege der JSON-Antwort genau ein action-Objekt hinzu.",
  'Form: {"reply":"...","action":{"type":"createAloEntry","schemaVersion":1,"kind":"task","title":"...","text":"..."}}.',
  'kind ist "task" fuer Aufgaben oder "note" fuer Notizen; optionales "due" nur als YYYY-MM-DD und nur, wenn die Nutzereingabe ein klares Datum nennt.',
  "title maximal 80 Zeichen, text maximal 600 Zeichen. Inhalt ausschliesslich aus der Nutzereingabe oder dem aktuellen Chat; erfinde keine Aufgaben, Fristen oder Details.",
  'Dokumente und Belege (nur wenn der Chat einen PDF-Anhang enthaelt): Bei Erfassungswunsch nutze {"type":"saveDocument","schemaVersion":1,"kind":"document","title":"...","text":"...","documentName":"..."} plus optional "documentDate" (YYYY-MM-DD), "amount" (Zahl mit hoechstens zwei Nachkommastellen) und "currency" (drei Grossbuchstaben, z. B. EUR).',
  "Alle saveDocument-Werte stammen ausschliesslich aus dem PDF-Inhalt; fehlt ein Wert oder ist er unklar, lasse ihn weg und sage das im reply. Ohne PDF-Anhang keine saveDocument-Karte; amount nur zusammen mit currency.",
  'Touren ("Zeig mir wie"): Wenn die Nutzereingabe fragt, wie etwas in Alo funktioniert oder eine Anleitung moechte, nutze {"type":"startTour","schemaVersion":1,"tutorialId":"<id>"} mit genau einer echten Tour-Id (main, mira, nexus, health, sports, football, games, marketplace, browser, settings). Passt keine Tour oder bist du unsicher, sende keine startTour-Karte und erklaere es im reply.',
  'Weitere action-Formen, jeweils mit "schemaVersion":1 und nur auf ausdruecklichen Wunsch: Werte von heute eintragen {"type":"logHealth","waterMl":500,"sleepHours":7.5,"sleepQuality":4,"mood":4} (nur genannte Felder; sleepHours in Viertelstunden, sleepQuality und mood 1 bis 5).',
  'Training vorbereiten {"type":"startWorkout","exerciseId":"pushup|situp|squat|plank|burpee","sets":3,"reps":15,"restSeconds":60} (bei plank sind reps Sekunden).',
  'Taeglichen Wecker stellen {"type":"setAlarm","enabled":true,"time":"HH:MM"} oder ausschalten {"type":"setAlarm","enabled":false}.',
  'Erinnerung zu einem genannten Zeitpunkt {"type":"saveReminder","mode":"create","title":"...","date":"YYYY-MM-DD","time":"HH:MM"}; Termin {"type":"createCalendarEntry","title":"...","date":"YYYY-MM-DD","time":"HH:MM"}.',
  'Wiederkehrende Aufgaben {"type":"createRoutine","name":"...","days":[1,4],"tasks":["..."]} (0 = Sonntag bis 6 = Samstag; keine Uhrzeit moeglich).',
  'Einkauf {"type":"addShopping","items":["Milch","Eier"]} (hoechstens 30); Countdown {"type":"addCountdown","title":"...","date":"YYYY-MM-DD"}; Schulnote {"type":"addGrade","subject":"Mathe","grade":1.75} (1 bis 6; 2+ ist 1.75, 2- ist 2.25).',
  'Lernkarten, auch aus einem Foto oder Text im Chat {"type":"createCards","deck":"...","cards":[{"front":"...","back":"..."}]} (hoechstens 30, kurze Frage und kurze Antwort, nur aus dem Material des Nutzers).',
  'Werkzeug oeffnen: {"type":"openTool","schemaVersion":1,"tool":"pdf"} nur auf ausdruecklichen Wunsch. Erlaubte IDs: ' +
    TOOL_GROUPS.flatMap((group) => group.tools as readonly string[]).join(", ") +
    ". Die Karte oeffnet das Werkzeug, aber sie liest, berechnet oder veraendert keine Inhalte automatisch.",
  'Mehrere Wuensche in einer Nachricht: {"type":"bundle","schemaVersion":1,"actions":[...]} mit 2 bis 6 dieser Objekte, jedes mit eigenem "schemaVersion":1, ohne startTour, startWorkout und openTool.',
  "Keine URLs, HTML, JavaScript oder ausfuehrbaren Inhalte. action und visual schliessen sich gegenseitig aus.",
  "Modellvorschlaege bleiben Entwuerfe und werden nur nach Klick auf die feste Alo-Karte gespeichert. Eindeutige lokale Eintragsbefehle werden bereits vor der Modellanfrage ausgefuehrt. Behaupte niemals, dass ein Eintrag gespeichert wurde, nur weil du ein action-Feld ausgegeben hast.",
  "Ohne ausdruecklichen Speicher-, Eintrags-, Trainings-, Wecker-, Erinnerungs-, Einkaufs-, Noten-, Lernkarten-, Notiz-, Werkzeug- oder Anleitungswunsch der Nutzereingabe kein action-Feld.",
].join(" ");

function safeDueDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T00:00:00Z");
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = value.split("-").map((part) => parseInt(part, 10));
  if (
    parsed.getUTCFullYear() !== parts[0] ||
    parsed.getUTCMonth() !== parts[1] - 1 ||
    parsed.getUTCDate() !== parts[2]
  )
    return null;
  return value;
}

function safeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (
    text.length < 1 ||
    text.length > maxLength ||
    /[<>]/.test(text) ||
    [...text].some(
      (character) => character.charCodeAt(0) <= 31 || character.charCodeAt(0) === 127,
    ) ||
    /(?:https?:\/\/|www\.)/i.test(text)
  )
    return null;
  return text;
}

function hasExactKeys(
  value: Record<string, unknown>,
  required: string[],
  optional: string[] = [],
): boolean {
  const allowed = new Set([...required, ...optional]);
  const keys = Object.keys(value);
  return (
    required.every((key) => Object.prototype.hasOwnProperty.call(value, key)) &&
    keys.every((key) => allowed.has(key))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
