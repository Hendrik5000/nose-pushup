import { historyExercise, type HistoryWorkout } from "./workout-history";

/** Bosses are beaten with trainings that were really saved, never with taps in the fight itself. */
export const BOSSES = [
  { id: "sofa", name: "Sofa-Schleim", hp: 60, line: "Bleib doch noch liegen!", turn: 0 },
  { id: "golem", name: "Ausreden-Golem", hp: 150, line: "Morgen ist auch noch ein Tag.", turn: 60 },
  { id: "hydra", name: "Snack-Hydra", hp: 300, line: "Nur noch ein Keks.", turn: 130 },
  { id: "frost", name: "Montags-Frost", hp: 500, line: "Viel zu kalt zum Trainieren.", turn: 200 },
  { id: "titan", name: "Muskelkater-Titan", hp: 800, line: "Spürst du das schon?", turn: 260 },
  { id: "drache", name: "Drache der Serie", hp: 1200, line: "Deine Serie gehört mir.", turn: 310 },
] as const;
export type BossId = (typeof BOSSES)[number]["id"];
export const isBossId = (id: unknown): id is BossId => BOSSES.some((boss) => boss.id === id);
export const bossOf = (id: BossId) => BOSSES.find((boss) => boss.id === id)!;

export type BossRow = {
  id: string;
  boss: BossId;
  /** When the fight began: only later trainings count. */
  since: string;
  /** Damage already shown, so that only new hits are played. */
  seen: number;
  /** When it was beaten, or empty while the fight goes on. */
  beaten: string;
};

/** A repetition is one hit, a burpee two; three seconds of holding are worth one. */
export function damageOf(row: Pick<HistoryWorkout, "exercise_id" | "count">): number {
  if (!Number.isFinite(row.count) || row.count <= 0) return 0;
  if (row.exercise_id === "burpee") return row.count * 2;
  return historyExercise(row.exercise_id).unit === "seconds"
    ? Math.floor(row.count / 3)
    : Math.floor(row.count);
}

export type BossHit = { id: string; name: string; damage: number; at: string };
export function bossFight(fight: Pick<BossRow, "boss" | "since">, rows: readonly HistoryWorkout[]) {
  const { hp } = bossOf(fight.boss);
  const from = Date.parse(fight.since);
  const hits: BossHit[] = rows
    .filter((row) => Date.parse(row.created_at) >= from)
    .map((row) => ({
      id: row.id,
      name: historyExercise(row.exercise_id).name,
      damage: damageOf(row),
      at: row.created_at,
    }))
    .filter((hit) => hit.damage > 0)
    .sort((a, b) => b.at.localeCompare(a.at));
  const damage = Math.min(
    hp,
    hits.reduce((sum, hit) => sum + hit.damage, 0),
  );
  return { hp, damage, left: hp - damage, beaten: damage >= hp, hits };
}

/** One boss after the other: the next opens once the one before it was beaten. */
export function openBosses(rows: readonly BossRow[]): number {
  let open = 1;
  while (open < BOSSES.length && rows.some((row) => row.boss === BOSSES[open - 1].id && row.beaten))
    open++;
  return open;
}
