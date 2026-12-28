import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { localDay } from "./alo-store";

/** A goal the person sets themselves: open a game this often by a day. Never gives XP. */
export type GameChallenge = {
  id: string;
  game: string;
  rounds: number;
  /** Counted games when it began; only later ones count. */
  from: number;
  until: string;
};
export const MAX_GAME_CHALLENGES = 10;
export const MAX_CHALLENGE_ROUNDS = 100;

const key = (owner: string) => scopedStorageKey("alo-game-challenges-v1", owner);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isCount = (value: unknown, least: number) =>
  Number.isSafeInteger(value) && Number(value) >= least;

export function isGameChallenge(value: unknown): value is GameChallenge {
  if (!value || typeof value !== "object") return false;
  const one = value as Partial<GameChallenge>;
  return (
    typeof one.id === "string" &&
    typeof one.game === "string" &&
    isCount(one.rounds, 1) &&
    Number(one.rounds) <= MAX_CHALLENGE_ROUNDS &&
    isCount(one.from, 0) &&
    typeof one.until === "string" &&
    DAY.test(one.until)
  );
}

/** Throws when the stored list is damaged, so that it is never replaced by an empty one. */
export function readGameChallenges(owner: string): GameChallenge[] {
  const raw = window.localStorage.getItem(key(owner));
  if (raw === null) return [];
  const list: unknown = JSON.parse(raw);
  if (!Array.isArray(list) || !list.every(isGameChallenge))
    throw new Error("Gespeicherte Challenges sind beschädigt.");
  return list;
}

export function saveGameChallenges(owner: string, challenges: GameChallenge[]) {
  if (challenges.length > MAX_GAME_CHALLENGES || !challenges.every(isGameChallenge))
    throw new Error("Bitte Anzahl und Datum prüfen.");
  window.localStorage.setItem(key(owner), JSON.stringify(challenges));
}

/** Progress from the games Alo has counted anyway; nobody types it in. */
export function challengeProgress(
  challenge: GameChallenge,
  counted: number,
  today = localDay(),
): { done: number; state: "open" | "reached" | "over" } {
  const done = Math.min(challenge.rounds, Math.max(0, counted - challenge.from));
  if (done >= challenge.rounds) return { done, state: "reached" };
  return { done, state: today > challenge.until ? "over" : "open" };
}
