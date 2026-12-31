import { isScores, type ArcadeRow } from "./arcade";
/** Small personal lists that stay on this device, one set for each account. */
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { validateCalendarDraft } from "./alo-calendar";
import { getAloOwner } from "./alo-store";
import { isBossFriends, isBossId, isBossTeam, type BossRow } from "./boss";
import type { MoodLevel } from "./extra-features";
import { isRaceKind, isRaceMarks, RACE_PARTS, type RaceKind } from "./race";

export type ShoppingRow = { id: string; name: string; done: boolean };
export type CountdownRow = { id: string; title: string; date: string };
export type GradeRow = {
  id: string;
  subject: string;
  /** 1 to 6 in quarter steps, or 0 to 15 points. */
  value: number;
  weight: number;
  date: string;
};
export type LiftRow = { id: string; exercise: string; kg: number; reps: number; date: string };
export type BodyRow = { id: string; part: string; cm: number; date: string };
export type RaceRow = { id: string; kind: RaceKind; date: string; marks: number[] };
export type DiaryRow = {
  id: string;
  date: string;
  mood: MoodLevel | null;
  text: string;
  photo: string;
};
/** A letter to oneself. `opened` stays empty until its day has come and it was opened. */
export type CapsuleRow = {
  id: string;
  text: string;
  written: string;
  opens: string;
  opened: string;
};
export type AloLists = {
  shopping: ShoppingRow;
  countdown: CountdownRow;
  grade: GradeRow;
  lift: LiftRow;
  body: BodyRow;
  race: RaceRow;
  diary: DiaryRow;
  capsule: CapsuleRow;
  boss: BossRow;
  arcade: ArcadeRow;
};
export type AloListName = keyof AloLists;
export const ALO_LISTS_EVENT = "alo-lists-changed";
export const MAX_ROWS = 1000;
export const aloListKey = (name: AloListName, userId: string) =>
  scopedStorageKey(`alo-list-${name}`, userId);

const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const day = (value: unknown): value is string =>
  !!validateCalendarDraft({ title: "Tag", date: value, time: "00:00" });
const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

const moment = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 30 && Number.isFinite(Date.parse(value));

const CHECKS: { [K in AloListName]: (row: Partial<AloLists[K]>) => boolean } = {
  shopping: (row) => text(row.name, 80) && typeof row.done === "boolean",
  countdown: (row) => text(row.title, 80) && day(row.date),
  grade: (row) =>
    text(row.subject, 60) &&
    between(row.value, 0, 15) &&
    between(row.weight, 0.5, 10) &&
    day(row.date),
  lift: (row) =>
    text(row.exercise, 60) &&
    between(row.kg, 0.5, 1000) &&
    between(row.reps, 1, 12) &&
    Number.isInteger(row.reps) &&
    day(row.date),
  body: (row) => text(row.part, 40) && between(row.cm, 5, 300) && day(row.date),
  race: (row) =>
    isRaceKind(row.kind) &&
    isRaceMarks(row.marks) &&
    row.marks.length === RACE_PARTS &&
    day(row.date),
  diary: (row) =>
    day(row.date) &&
    (row.mood === null || [1, 2, 3, 4, 5].includes(row.mood as number)) &&
    typeof row.text === "string" &&
    row.text.length <= 4000 &&
    typeof row.photo === "string" &&
    (!row.photo ||
      (row.photo.length <= 400_000 && /^data:image\/jpeg;base64,[\w+/=]+$/.test(row.photo))) &&
    !!(row.text.trim() || row.photo || row.mood),
  capsule: (row) =>
    text(row.text, 4000) &&
    day(row.written) &&
    day(row.opens) &&
    row.opens > row.written &&
    (row.opened === "" || day(row.opened)),
  boss: (row) =>
    isBossId(row.boss) &&
    moment(row.since) &&
    between(row.seen, 0, 100_000) &&
    (row.beaten === "" || moment(row.beaten)) &&
    (row.team === undefined || isBossTeam(row.team)) &&
    (row.friends === undefined || isBossFriends(row.friends)),
  arcade: (row) =>
    (row.kind === "game" || row.kind === "duel") &&
    day(row.day) &&
    isScores(row.kind, row.scores) &&
    typeof row.who === "string" &&
    row.who.length <= 60,
};
export function isAloRow<K extends AloListName>(name: K, row: unknown): row is AloLists[K] {
  return (
    !!row &&
    typeof row === "object" &&
    text((row as { id?: unknown }).id, 80) &&
    CHECKS[name](row as Partial<AloLists[K]>)
  );
}

function requireOwner(userId: string) {
  if (!userId || getAloOwner() !== userId) throw new Error("Konto gewechselt. Bitte neu öffnen.");
}
/** Throws rather than showing an empty list over entries it cannot read. */
export function readAloList<K extends AloListName>(name: K, userId: string): AloLists[K][] {
  requireOwner(userId);
  const rows: unknown = JSON.parse(window.localStorage.getItem(aloListKey(name, userId)) ?? "[]");
  if (!Array.isArray(rows) || !rows.every((row) => isAloRow(name, row)))
    throw new Error("Die gespeicherten Einträge sind nicht lesbar und bleiben unverändert.");
  return rows as AloLists[K][];
}
function write<K extends AloListName>(name: K, userId: string, rows: AloLists[K][]) {
  if (rows.length > MAX_ROWS) throw new Error("Die Liste ist voll.");
  if (!rows.every((row) => isAloRow(name, row))) throw new Error("Bitte prüfe deine Eingabe.");
  try {
    window.localStorage.setItem(aloListKey(name, userId), JSON.stringify(rows));
  } catch {
    throw new Error("Der Speicher auf diesem Gerät ist voll.");
  }
  window.dispatchEvent(new CustomEvent(ALO_LISTS_EVENT, { detail: name }));
}
/** Every change starts from what is stored now, so a second tab loses nothing. */
export function addAloRows<K extends AloListName>(
  name: K,
  userId: string,
  drafts: Omit<AloLists[K], "id">[],
): AloLists[K][] {
  const added = drafts.map((draft) => ({ ...draft, id: crypto.randomUUID() }) as AloLists[K]);
  write(name, userId, [...readAloList(name, userId), ...added]);
  return added;
}
export function changeAloRow<K extends AloListName>(
  name: K,
  userId: string,
  id: string,
  change: Partial<AloLists[K]>,
) {
  write(
    name,
    userId,
    readAloList(name, userId).map((row) => (row.id === id ? { ...row, ...change, id } : row)),
  );
}
/** Returns a function that puts the rows back where they were. */
export function removeAloRows<K extends AloListName>(
  name: K,
  userId: string,
  ids: readonly string[],
): () => void {
  const before = readAloList(name, userId);
  write(
    name,
    userId,
    before.filter((row) => !ids.includes(row.id)),
  );
  return () => {
    const now = readAloList(name, userId);
    const known = new Set(now.map((row) => row.id));
    const next = [...now];
    before.forEach((row, index) => {
      if (ids.includes(row.id) && !known.has(row.id)) next.splice(index, 0, row);
    });
    write(name, userId, next);
  };
}
