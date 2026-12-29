import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { calendarDate, validateCalendarDraft } from "./alo-calendar";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export const FINANCE_CATEGORIES = [
  "Gehalt/Taschengeld",
  "Essen",
  "Mobilität",
  "Freizeit",
  "Schule",
  "Sonstiges",
] as const;
export type FinanceCategory = (typeof FINANCE_CATEGORIES)[number];
export type FinanceEntry = {
  id: string;
  title: string;
  date: string;
  direction: "income" | "expense";
  cents: number;
  category: FinanceCategory;
};
export type Flashcard = {
  id: string;
  front: string;
  back: string;
  deck: string;
  due: string;
  intervalDays: number;
  reviews: number;
  lastReview: string | null;
};
type ToolKind = "finance" | "flashcards";
export const personalToolKey = (kind: ToolKind, userId: string) =>
  scopedStorageKey("alo-personal-tools-" + kind, userId);

function localOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
}
function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!validateCalendarDraft({ title: "Tag", date: value, time: "00:00" })
  );
}
function validText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= max &&
    ![...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  );
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function parseEuroCents(raw: string): number | null {
  const match = raw.trim().match(/^(\d{1,7})(?:[,.](\d{1,2}))?$/);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100_000_000 ? cents : null;
}
export function isFinanceEntry(value: unknown): value is FinanceEntry {
  return (
    record(value) &&
    validText(value.id, 80) &&
    validText(value.title, 100) &&
    validDate(value.date) &&
    (value.direction === "income" || value.direction === "expense") &&
    typeof value.cents === "number" &&
    Number.isSafeInteger(value.cents) &&
    value.cents > 0 &&
    value.cents <= 100_000_000 &&
    FINANCE_CATEGORIES.includes(value.category as FinanceCategory)
  );
}
export function isFlashcard(value: unknown): value is Flashcard {
  return (
    record(value) &&
    validText(value.id, 80) &&
    validText(value.front, 300) &&
    validText(value.back, 600) &&
    validText(value.deck, 80) &&
    validDate(value.due) &&
    typeof value.intervalDays === "number" &&
    Number.isInteger(value.intervalDays) &&
    value.intervalDays >= 0 &&
    value.intervalDays <= 365 &&
    typeof value.reviews === "number" &&
    Number.isSafeInteger(value.reviews) &&
    value.reviews >= 0 &&
    (value.lastReview === null || validDate(value.lastReview))
  );
}
function readList<T extends { id: string }>(
  kind: ToolKind,
  validate: (v: unknown) => v is T,
  userId: string,
  epoch: number,
): T[] {
  localOwner(userId, epoch);
  const raw: unknown = JSON.parse(
    window.localStorage.getItem(personalToolKey(kind, userId)) ?? "[]",
  );
  if (
    !Array.isArray(raw) ||
    raw.length > 2000 ||
    !raw.every(validate) ||
    new Set(raw.map((row) => row.id)).size !== raw.length
  )
    throw Error("Gespeicherte Daten nicht lesbar.");
  return raw;
}
function writeList<T extends { id: string }>(
  kind: ToolKind,
  userId: string,
  epoch: number,
  rows: T[],
) {
  localOwner(userId, epoch);
  if (rows.length > 2000) throw Error("Speicherlimit erreicht.");
  window.localStorage.setItem(personalToolKey(kind, userId), JSON.stringify(rows));
  window.dispatchEvent(new Event("alo-personal-tools-changed"));
}
export const readFinance = (userId: string, epoch: number) =>
  readList("finance", isFinanceEntry, userId, epoch);
export const readFlashcards = (userId: string, epoch: number) =>
  readList("flashcards", isFlashcard, userId, epoch);
export function addFinance(userId: string, epoch: number, draft: Omit<FinanceEntry, "id">) {
  const rows = readFinance(userId, epoch);
  const row = { ...draft, id: crypto.randomUUID() };
  if (!isFinanceEntry(row)) throw Error("Eintrag prüfen.");
  writeList("finance", userId, epoch, [...rows, { ...row, title: row.title.trim() }]);
}
export function deleteFinance(userId: string, epoch: number, id: string) {
  writeList(
    "finance",
    userId,
    epoch,
    readFinance(userId, epoch).filter((row) => row.id !== id),
  );
}
export function financeSummary(rows: readonly FinanceEntry[], month: string) {
  const filtered = rows.filter((row) => row.date.startsWith(month + "-"));
  const income = filtered
    .filter((row) => row.direction === "income")
    .reduce((sum, row) => sum + row.cents, 0);
  const expense = filtered
    .filter((row) => row.direction === "expense")
    .reduce((sum, row) => sum + row.cents, 0);
  const categories = FINANCE_CATEGORIES.map((category) => ({
    category,
    cents: filtered
      .filter((row) => row.direction === "expense" && row.category === category)
      .reduce((sum, row) => sum + row.cents, 0),
  })).filter((row) => row.cents > 0);
  return {
    income,
    expense,
    balance: income - expense,
    categories,
    rows: filtered.slice().sort((a, b) => b.date.localeCompare(a.date)),
  };
}
function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}
export function financeCsv(rows: readonly FinanceEntry[]) {
  return [
    "Datum;Art;Kategorie;Titel;Betrag (EUR)",
    ...rows.map((row) =>
      [
        row.date,
        row.direction === "income" ? "Einnahme" : "Ausgabe",
        row.category,
        row.title,
        (row.cents / 100).toFixed(2).replace(".", ","),
      ]
        .map(csvCell)
        .join(";"),
    ),
  ].join("\r\n");
}
export function addFlashcard(
  userId: string,
  epoch: number,
  front: string,
  back: string,
  deck: string,
  today = calendarDate(),
) {
  const rows = readFlashcards(userId, epoch);
  const card = {
    id: crypto.randomUUID(),
    front: front.trim(),
    back: back.trim(),
    deck: deck.trim(),
    due: today,
    intervalDays: 0,
    reviews: 0,
    lastReview: null,
  };
  if (!isFlashcard(card)) throw Error("Lernkarte prüfen.");
  writeList("flashcards", userId, epoch, [...rows, card]);
}
/** All of them or none; returns the new cards. */
export function addFlashcards(
  userId: string,
  epoch: number,
  deck: string,
  drafts: readonly { front: string; back: string }[],
  today = calendarDate(),
): Flashcard[] {
  const cards = drafts.map(({ front, back }) => ({
    id: crypto.randomUUID(),
    front: front.trim(),
    back: back.trim(),
    deck: deck.trim(),
    due: today,
    intervalDays: 0,
    reviews: 0,
    lastReview: null,
  }));
  if (!cards.length || !cards.every(isFlashcard)) throw Error("Lernkarten prüfen.");
  writeList("flashcards", userId, epoch, [...readFlashcards(userId, epoch), ...cards]);
  return cards;
}
export function deleteFlashcard(userId: string, epoch: number, id: string) {
  writeList(
    "flashcards",
    userId,
    epoch,
    readFlashcards(userId, epoch).filter((row) => row.id !== id),
  );
}
export function dueFlashcards(cards: readonly Flashcard[], today: string, deck?: string) {
  return cards
    .filter((card) => card.due <= today && (!deck || card.deck === deck))
    .slice()
    .sort((a, b) => a.due.localeCompare(b.due));
}
function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const result = new Date(y, m - 1, d + days, 12);
  return calendarDate(result);
}
export function nextFlashcard(
  card: Flashcard,
  rating: "again" | "good" | "easy",
  today: string,
): Flashcard {
  if (
    !isFlashcard(card) ||
    !validDate(today) ||
    card.due > today ||
    !["again", "good", "easy"].includes(rating)
  )
    throw Error("Karte oder Bewertung ungültig.");
  const intervalDays =
    rating === "again"
      ? 0
      : rating === "good"
        ? Math.min(365, Math.max(1, card.intervalDays * 2))
        : Math.min(365, Math.max(3, card.intervalDays * 3));
  return {
    ...card,
    intervalDays,
    due: addDays(today, intervalDays),
    reviews: card.reviews + 1,
    lastReview: today,
  };
}
export function reviewFlashcard(
  userId: string,
  epoch: number,
  expected: Flashcard,
  rating: "again" | "good" | "easy",
  today = calendarDate(),
) {
  const rows = readFlashcards(userId, epoch);
  const current = rows.find((row) => row.id === expected.id);
  if (!current || JSON.stringify(current) !== JSON.stringify(expected))
    throw Error("Karte wurde geändert.");
  const next = nextFlashcard(current, rating, today);
  writeList(
    "flashcards",
    userId,
    epoch,
    rows.map((row) => (row.id === next.id ? next : row)),
  );
}
