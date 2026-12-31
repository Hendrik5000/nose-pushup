import { useEffect, type RefObject } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { getAloOwner } from "./alo-store";

/** A game of chess that is not over. The board itself decides which moves are legal. */
export type ChessMatch = {
  mode: "mira" | "local";
  /** The own colour against Mira. */
  color: "w" | "b";
  /** From, to and what a pawn became, for example "e2e4" or "e7e8q". */
  moves: string[];
  /** When the last move was made. */
  at: number;
};
type Position = Omit<ChessMatch, "at">;

const MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const MAX_MOVES = 1200;
/** After a while without a move it no longer goes on, it waits. */
const NOW_MS = 30 * 60_000;

function position(value: unknown): Position | null {
  if (!value || typeof value !== "object") return null;
  const { mode, color, moves } = value as Record<string, unknown>;
  if ((mode !== "mira" && mode !== "local") || (color !== "w" && color !== "b")) return null;
  if (!Array.isArray(moves) || moves.length > MAX_MOVES) return null;
  if (!moves.every((move) => typeof move === "string" && MOVE.test(move))) return null;
  return { mode, color, moves: [...moves] };
}

export function parseChessMatch(text: string | null): ChessMatch | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as { at?: unknown };
    const match = position(value);
    return match?.moves.length && typeof value.at === "number" && Number.isFinite(value.at)
      ? { ...match, at: value.at }
      : null;
  } catch {
    return null;
  }
}

const keyOf = (userId: string) => scopedStorageKey("alo-chess-match", userId);

export function readChessMatch(userId: string): ChessMatch | null {
  if (!userId || getAloOwner() !== userId) return null;
  return parseChessMatch(window.localStorage.getItem(keyOf(userId)));
}

/** A finished or a new game leaves nothing behind. */
export function keepChessMatch(userId: string, next: Position & { over: boolean }): void {
  if (!userId || getAloOwner() !== userId) return;
  const { over, ...match } = next;
  try {
    if (over || !match.moves.length) return window.localStorage.removeItem(keyOf(userId));
    // The board tells the same position again when it was only put back.
    const before = readChessMatch(userId);
    const same =
      before && JSON.stringify({ ...before, at: 0 }) === JSON.stringify({ ...match, at: 0 });
    if (!same)
      window.localStorage.setItem(keyOf(userId), JSON.stringify({ ...match, at: Date.now() }));
  } catch {
    // A full device keeps nobody from playing on.
  }
}

/** What the board in its sandbox says: that it is there, or how the game stands. */
export function readChessEvent(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): "ready" | (Position & { over: boolean }) | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return null;
  if (data.type === "alo:chess:ready:v1") return "ready";
  if (data.type !== "alo:chess:match:v1" || typeof data.over !== "boolean") return null;
  const match = position(data);
  return match && { ...match, over: data.over };
}

export const chessResumeMessage = (match: ChessMatch | null) => ({
  type: "alo:chess:resume:v1" as const,
  match: match && { mode: match.mode, color: match.color, moves: match.moves },
});

export const isChessNow = (match: ChessMatch, now: number) => now - match.at < NOW_MS;

export function chessDetail({ mode, color, moves }: Position): string {
  const turn = moves.length % 2 ? "b" : "w";
  if (mode === "local") return `${turn === "w" ? "Weiß" : "Schwarz"} ist am Zug`;
  return turn === color ? "Du bist am Zug" : "Mira ist am Zug";
}

/** Gives the board its unfinished game back and keeps every move after that. */
export function useChessMatch(
  userId: string,
  active: boolean,
  frame: RefObject<HTMLIFrameElement | null>,
) {
  useEffect(() => {
    if (!active) return;
    const receive = (event: MessageEvent) => {
      const board = frame.current?.contentWindow ?? null;
      const told = readChessEvent(event, board);
      if (told === "ready") board?.postMessage(chessResumeMessage(readChessMatch(userId)), "*");
      else if (told) keepChessMatch(userId, told);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [userId, active, frame]);
}
