import { chance, isSealed, nameFromCode, nameToCode, sealCode } from "./friend-code";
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
  /** Names a fight that is fought together. */
  team?: string;
  friends?: BossFriend[];
};
/** What a friend said in a message. `by` tells two people of the same name apart. */
export type BossFriend = { by: string; who: string; damage: number };

/** A repetition is one hit, a burpee two; three seconds of holding are worth one. */
export function damageOf(row: Pick<HistoryWorkout, "exercise_id" | "count">): number {
  if (!Number.isFinite(row.count) || row.count <= 0) return 0;
  if (row.exercise_id === "burpee") return row.count * 2;
  return historyExercise(row.exercise_id).unit === "seconds"
    ? Math.floor(row.count / 3)
    : Math.floor(row.count);
}

export type BossHit = { id: string; name: string; damage: number; at: string };
export function bossFight(
  fight: Pick<BossRow, "boss" | "since" | "friends">,
  rows: readonly HistoryWorkout[],
) {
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
  const own = hits.reduce((sum, hit) => sum + hit.damage, 0);
  const help = (fight.friends ?? []).reduce((sum, friend) => sum + friend.damage, 0);
  const damage = Math.min(hp, own + help);
  return { hp, own, damage, left: hp - damage, beaten: damage >= hp, hits };
}

/** One boss after the other: the next opens once the one before it was beaten. */
export function openBosses(rows: readonly BossRow[]): number {
  let open = 1;
  while (open < BOSSES.length && rows.some((row) => row.boss === BOSSES[open - 1].id && row.beaten))
    open++;
  return open;
}

export const MAX_FRIENDS = 20;
const MAX_DAMAGE = 99_999;
const TEAM = /^[0-9a-z]{4,8}$/;
export const isBossTeam = (team: unknown): team is string =>
  typeof team === "string" && TEAM.test(team);
export const isBossFriends = (friends: unknown): friends is BossFriend[] =>
  Array.isArray(friends) &&
  friends.length <= MAX_FRIENDS &&
  friends.every(
    (one: Partial<BossFriend> | null) =>
      !!one &&
      isBossTeam(one.by) &&
      typeof one.who === "string" &&
      one.who.length > 0 &&
      one.who.length <= 60 &&
      Number.isInteger(one.damage) &&
      one.damage! >= 0 &&
      one.damage! <= MAX_DAMAGE,
  );
export const newBossTeam = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (value) => (value % 36).toString(36)).join(
    "",
  );
/** Says who sent it without giving the account away. */
export const bossMark = (userId: string) =>
  Math.floor(36 ** 5 + chance(`boss ${userId}`)() * 35 * 36 ** 5).toString(36);

/** The own hits of a shared fight as text, to be sent by hand. */
export const hitCode = (hit: BossFriend & { boss: BossId; team: string }) =>
  sealCode(
    `ALOB-${hit.boss}-${hit.team}-${hit.by}-${Math.min(MAX_DAMAGE, hit.damage)}-${nameToCode(hit.who)}`,
  );
const HIT =
  /ALOB-([a-z]+)-([0-9a-z]{4,8})-([0-9a-z]{4,8})-(\d{1,5})-([\w-]{1,80})-([0-9a-z]{1,7})/g;
/** All hits in a text, so a whole group chat can be pasted at once. */
export function readHits(message: string) {
  return [...message.matchAll(HIT)].flatMap(([code, boss, team, by, damage, name]) => {
    const who = nameFromCode(name);
    return who && isBossId(boss) && isSealed(code)
      ? [{ boss, team, by, who, damage: Number(damage) }]
      : [];
  });
}

/** What a message changes: the fight that goes on, a new one, or nothing and why. */
export function joinHits(
  rows: readonly BossRow[],
  message: string,
  userId: string,
  now: string,
):
  | { problem: string }
  | { names: string[]; change: Partial<BossRow>; id: string }
  | { names: string[]; start: Omit<BossRow, "id"> } {
  const found = readHits(message);
  if (!found.length) return { problem: "In diesem Text stecken keine Treffer aus Alo." };
  const hits = found.filter((hit) => hit.by !== bossMark(userId));
  if (!hits.length) return { problem: "Das ist deine eigene Nachricht." };
  const running = rows.find((row) => !row.beaten);
  const over = (team: string) => rows.some((row) => row.beaten && row.team === team);
  const known = running?.friends ?? [];
  const boss = running?.boss ?? hits.find((hit) => !over(hit.team))?.boss;
  // As soon as somebody helps, the fight is settled; before that the smaller name wins on both sides.
  const team = known.length
    ? running!.team!
    : [
        running?.team,
        ...hits.filter((hit) => hit.boss === boss && !over(hit.team)).map((hit) => hit.team),
      ]
        .filter(isBossTeam)
        .sort()[0];
  const fitting = hits.filter(
    (hit) => hit.boss === boss && !over(hit.team) && (!known.length || hit.team === team),
  );
  if (!fitting.length)
    return {
      problem: hits.every((hit) => over(hit.team))
        ? "Diesen Kampf habt ihr schon gewonnen."
        : hits.some((hit) => hit.boss !== boss)
          ? `Diese Treffer gehören zum Kampf gegen ${bossOf(hits.find((hit) => hit.boss !== boss)!.boss).name}.`
          : "Diese Treffer gehören zu einem anderen gemeinsamen Kampf.",
    };
  const friends = new Map(known.map((one) => [one.by, one]));
  for (const { by, who, damage } of fitting)
    // An older message that is pasted again takes nothing away.
    friends.set(by, { by, who, damage: Math.max(damage, friends.get(by)?.damage ?? 0) });
  if (friends.size > MAX_FRIENDS)
    return { problem: `In einem Kampf ist Platz für ${MAX_FRIENDS} Freunde.` };
  const names = [...new Set(fitting.map((hit) => hit.who))];
  const shared = { team, friends: [...friends.values()] };
  return running
    ? { names, id: running.id, change: shared }
    : { names, start: { boss: boss!, since: now, seen: 0, beaten: "", ...shared } };
}
