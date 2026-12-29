/** Versionierte, streng validierte Aktionskarten, die Mira im Chat vorschlagen darf. */

import { getAloOwner, getAloOwnerEpoch, putAlo, type AloRecord } from "./alo-store";
import { ALL_TUTORIALS } from "./tutorials";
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
export type MiraActionCard =
  | MiraEntryActionCard
  | MiraDocumentActionCard
  | MiraTourActionCard
  | MiraCalendarActionCard
  | MiraDayActionCard
  | MiraReminderActionCard;

const LOCAL_TASK_PREFIX =
  /^(?:(?:bitte )?(?:erstelle|erstelle mir|erzeuge|lege an|speichere) (?:eine )?aufgabe|(?:please )?create (?:a )?task|aufgabe|task):[ ]*/i;
const LOCAL_NOTE_PREFIX =
  /^(?:(?:bitte )?(?:erstelle|erstelle mir|schreibe|speichere) (?:eine )?notiz|(?:please )?(?:create|save) (?:a )?note|notiz|note):[ ]*/i;

export function isLocalMiraEntryCommand(input: string): boolean {
  const text = input.trim();
  return (
    LOCAL_TASK_PREFIX.test(text) ||
    LOCAL_NOTE_PREFIX.test(text) ||
    isCalendarCommand(text) ||
    isMiraReminderCommand(text) ||
    parseMiraDayCommand(text) !== null
  );
}

type MiraEntryOrCalendar = MiraEntryActionCard | MiraCalendarActionCard;
type LocalMiraAction = MiraEntryOrCalendar | MiraDayActionCard | MiraReminderActionCard | null;

export function parseLocalMiraEntry(input: string): LocalMiraAction {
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
  if (isCalendarCommand(source)) {
    const draft = parseCalendarCommand(source);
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
  return null;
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
 * Schreibt den Eintrag nur, wenn diese Funktion durch einen ausdruecklichen
 * Nutzerklick in der UI laeuft. Niemals aus automatischen Antwortpfaden aufrufen.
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
  "Keine URLs, HTML, JavaScript oder ausfuehrbaren Inhalte. action und visual schliessen sich gegenseitig aus.",
  "Das Speichern passiert nur nach ausdruecklichem Klick des Nutzers auf der festen Alo-Karte; erwaehne im reply knapp, dass die Bestaetigungskarte bereitsteht.",
  "Ohne ausdruecklichen Speicher-, Erinnerungs-, Notiz- oder Anleitungswunsch der Nutzereingabe kein action-Feld.",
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
