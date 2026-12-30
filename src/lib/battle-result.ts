export type BattleOutcome = "won" | "lost" | "draw" | "running";

/** A finished battle without a winner is a draw, never a defeat. */
export function battleResult(
  battle: { status: string; winner_id: string | null },
  me: string,
): BattleOutcome {
  if (battle.status !== "finished") return "running";
  if (!battle.winner_id) return "draw";
  return battle.winner_id === me ? "won" : "lost";
}

export const OUTCOME_LABEL: Record<BattleOutcome, string> = {
  won: "Sieg",
  lost: "Niederlage",
  draw: "Unentschieden",
  running: "Läuft",
};
