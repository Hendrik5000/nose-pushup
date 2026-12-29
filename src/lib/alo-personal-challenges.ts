import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { calendarDate } from "./alo-calendar";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export type PersonalChallengeStep = { id: string; title: string; completedOn: string | null };
export type PersonalWeeklyChallenge = {
  id: string;
  title: string;
  weekStart: string;
  weekEnd: string;
  steps: PersonalChallengeStep[];
};
export const PERSONAL_CHALLENGES_CHANGED = "alo-personal-challenges-changed";
export const personalChallengesKey = (userId: string) =>
  scopedStorageKey("alo-personal-weekly-challenges", userId);
const LIMIT = 200;
const validTitle = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= 100 &&
  !(
    [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
    /[<>]/.test(value)
  );
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T12:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
export function personalChallengeWeek(now = new Date()) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  monday.setDate(monday.getDate() - (monday.getDay() || 7) + 1);
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  return { weekStart: calendarDate(monday), weekEnd: calendarDate(sunday) };
}
export function personalChallengeProgress(challenge: PersonalWeeklyChallenge) {
  const completed = challenge.steps.filter((step) => step.completedOn !== null).length;
  return {
    completed,
    total: challenge.steps.length,
    percent: Math.round((completed / challenge.steps.length) * 100),
  };
}
function validChallenge(value: unknown): value is PersonalWeeklyChallenge {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<PersonalWeeklyChallenge>;
  if (
    typeof c.id !== "string" ||
    !c.id ||
    !validTitle(c.title) ||
    !validDate(c.weekStart) ||
    !validDate(c.weekEnd) ||
    !Array.isArray(c.steps) ||
    c.steps.length < 1 ||
    c.steps.length > 8
  )
    return false;
  const week = personalChallengeWeek(new Date(c.weekStart + "T12:00:00"));
  if (week.weekStart !== c.weekStart || week.weekEnd !== c.weekEnd) return false;
  return (
    c.steps.every(
      (step) =>
        step &&
        typeof step.id === "string" &&
        !!step.id &&
        validTitle(step.title) &&
        (step.completedOn === null ||
          (validDate(step.completedOn) &&
            step.completedOn >= c.weekStart! &&
            step.completedOn <= c.weekEnd!)),
    ) && new Set(c.steps.map((step) => step.id)).size === c.steps.length
  );
}
function requireOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte erneut öffnen.");
}
export function readPersonalChallenges(userId: string, epoch: number): PersonalWeeklyChallenge[] {
  requireOwner(userId, epoch);
  const raw: unknown = JSON.parse(
    window.localStorage.getItem(personalChallengesKey(userId)) ?? "[]",
  );
  if (
    !Array.isArray(raw) ||
    raw.length > LIMIT ||
    !raw.every(validChallenge) ||
    new Set(raw.map((c) => c.id)).size !== raw.length
  )
    throw Error("Challenge-Daten nicht lesbar. Vorhandene Daten bleiben erhalten.");
  return raw;
}
function write(userId: string, epoch: number, rows: PersonalWeeklyChallenge[]) {
  requireOwner(userId, epoch);
  window.localStorage.setItem(personalChallengesKey(userId), JSON.stringify(rows));
  window.dispatchEvent(new Event(PERSONAL_CHALLENGES_CHANGED));
  return rows;
}
export function createPersonalChallenge(
  userId: string,
  epoch: number,
  title: string,
  steps: string[],
  now = new Date(),
  expectedWeek = personalChallengeWeek(now).weekStart,
) {
  const rows = readPersonalChallenges(userId, epoch);
  const week = personalChallengeWeek(now);
  if (expectedWeek !== week.weekStart) throw Error("Neue Woche – bitte Zeitraum prüfen.");
  if (!validTitle(title) || steps.length < 1 || steps.length > 8 || !steps.every(validTitle))
    throw Error("Titel und 1–8 gültige Teilziele eingeben.");
  const clean = steps.map((s) => s.trim());
  if (new Set(clean.map((s) => s.toLocaleLowerCase("de-DE"))).size !== clean.length)
    throw Error("Teilziele müssen verschieden sein.");
  if (
    rows.some(
      (c) =>
        c.weekStart === week.weekStart &&
        c.title.toLocaleLowerCase("de-DE") === title.trim().toLocaleLowerCase("de-DE"),
    )
  )
    throw Error("Dieses Wochenziel existiert bereits.");
  if (rows.length >= LIMIT)
    throw Error("200 Ziele gespeichert. Entferne bei Bedarf ein altes Ziel ausdrücklich.");
  const entry: PersonalWeeklyChallenge = {
    id: crypto.randomUUID(),
    title: title.trim(),
    ...week,
    steps: clean.map((title) => ({ id: crypto.randomUUID(), title, completedOn: null })),
  };
  return write(userId, epoch, [entry, ...rows]);
}
/** Explicit desired state is idempotent, unlike a toggle based on a stale view. */
export function setPersonalChallengeStep(
  userId: string,
  epoch: number,
  id: string,
  stepId: string,
  done: boolean,
  now = new Date(),
) {
  const rows = readPersonalChallenges(userId, epoch);
  const challenge = rows.find((c) => c.id === id);
  const today = calendarDate(now);
  if (!challenge || today < challenge.weekStart || today > challenge.weekEnd)
    throw Error("Dieses Wochenziel ist nicht mehr aktiv.");
  const step = challenge.steps.find((s) => s.id === stepId);
  if (!step) throw Error("Teilziel nicht gefunden.");
  if ((step.completedOn !== null) === done) return rows;
  return write(
    userId,
    epoch,
    rows.map((c) =>
      c.id === id
        ? {
            ...c,
            steps: c.steps.map((s) =>
              s.id === stepId ? { ...s, completedOn: done ? today : null } : s,
            ),
          }
        : c,
    ),
  );
}
export function removePersonalChallenge(userId: string, epoch: number, id: string) {
  const rows = readPersonalChallenges(userId, epoch);
  if (!rows.some((c) => c.id === id)) return rows;
  return write(
    userId,
    epoch,
    rows.filter((c) => c.id !== id),
  );
}
