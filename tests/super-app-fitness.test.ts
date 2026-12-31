import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyFrom } from "../src/lib/body-model";
import { isAloRow } from "../src/lib/alo-lists";
import {
  bossFight,
  bossMark,
  BOSSES,
  damageOf,
  hitCode,
  joinHits,
  openBosses,
  type BossRow,
} from "../src/lib/boss";
import { capsuleDate, capsuleState } from "../src/lib/capsule";
import { ghostAt, ghostText, isBetterGhost, isGhost, markRep } from "../src/lib/ghost";
import { parseLifeLook } from "../src/lib/life-look";
import { lifeLevel, lifeRewards, lifeSkills, skillLevel, skillNeeds } from "../src/lib/life-rpg";
import { MUSCLE_IDS, musclesOf, muscleStates } from "../src/lib/muscles";
import { wheelFields, wheelLevelFor, wheelTurn } from "../src/lib/workout-wheel";

const row = (id: string, exercise_id: string, count: number, created_at: string) => ({
  id,
  exercise_id,
  count,
  created_at,
});

test("a boss is hurt only by what was saved after the fight began", () => {
  const since = "2026-05-02T10:00:00.000Z";
  const rows = [
    row("before", "pushup", 500, "2026-05-02T09:59:59.000Z"),
    row("a", "pushup", 20, "2026-05-02T10:05:00.000Z"),
    row("b", "burpee", 10, "2026-05-02T11:00:00.000Z"),
    row("c", "plank", 31, "2026-05-03T11:00:00.000Z"),
    row("broken", "pushup", Number.NaN, "2026-05-03T11:00:00.000Z"),
  ];
  const fight = bossFight({ boss: "sofa", since }, rows);
  assert.deepEqual([fight.damage, fight.left, fight.beaten], [50, 10, false]);
  assert.deepEqual(
    fight.hits.map((hit) => hit.id),
    ["c", "b", "a"],
  );
  const more = [...rows, row("d", "squat", 90, "2026-05-04T11:00:00.000Z")];
  assert.deepEqual(bossFight({ boss: "sofa", since }, more).left, 0);
  assert.equal(damageOf({ exercise_id: "pushup", count: -4 }), 0);
});

test("bosses open one after the other", () => {
  const fight = (boss: "sofa" | "golem", beaten: string) => ({
    id: boss,
    boss,
    since: "2026-05-02T10:00:00.000Z",
    seen: 0,
    beaten,
  });
  assert.equal(openBosses([]), 1);
  assert.equal(openBosses([fight("sofa", "")]), 1);
  assert.equal(openBosses([fight("sofa", "2026-05-03T10:00:00.000Z")]), 2);
  assert.equal(openBosses([fight("golem", "2026-05-03T10:00:00.000Z")]), 1);
  assert.equal(new Set(BOSSES.map((boss) => boss.id)).size, BOSSES.length);
});

test("the wheel stops with the chosen field under the pointer, wherever it stood", () => {
  for (const from of [0, 37.5, 1822.5])
    for (let index = 0; index < 8; index++) {
      const end = wheelTurn(from, index, 8);
      assert.ok(end - from >= 5 * 360 && end - from < 6 * 360);
      // The middle of the field, turned along with the wheel, stands on top.
      assert.ok(Math.abs((((index + 0.5) * 45 + end) % 360) - 0) < 1e-6);
    }
});

test("the wheel never asks for more than somebody can do", () => {
  for (const [level] of [["easy"], ["middle"], ["hard"]] as const)
    for (const field of wheelFields(level, { pushup: 20, squat: 30, plank: 60 })) {
      const best = { pushup: 20, squat: 30, plank: 60 }[field.exercise];
      if (best) assert.ok(field.reps <= best, `${level} ${field.name} ${field.reps}`);
      assert.ok(field.reps >= 3);
    }
  assert.equal(wheelLevelFor(undefined), "easy");
  assert.equal(wheelLevelFor(20), "middle");
  assert.equal(wheelLevelFor(50), "hard");
});

test("all known positive bests cap the workout wheel, including one rep and a short hold", () => {
  const bests: Record<string, number> = { pushup: 1, squat: 2, plank: 3, burpee: 1, situp: 2 };
  for (const [level] of [["easy"], ["middle"], ["hard"]] as const)
    for (const field of wheelFields(level, bests)) {
      assert.ok(field.reps >= 1);
      assert.ok(field.reps <= bests[field.exercise], field.name);
    }
  for (const field of wheelFields("hard", { pushup: Infinity, plank: NaN }))
    assert.ok(Number.isFinite(field.reps) && field.reps > 0);
});

test("a ghost runs at the pace of its own set", () => {
  const ghost = { date: "2026-05-01T10:00:00.000Z", marks: [1000, 2000, 4000] };
  assert.equal(ghostAt(ghost, 0), 0);
  assert.equal(ghostAt(ghost, 1500), 1.5);
  assert.equal(ghostAt(ghost, 9000), 3);
  assert.equal(ghostText(ghost, 1, 1000), "Gleichauf mit deinem Geist");
  assert.equal(ghostText(ghost, 2, 1000), "1 vor deinem Geist");
  assert.equal(ghostText(ghost, 1, 5000), "2 hinter deinem Geist");
  assert.match(ghostText(ghost, 4, 5000), /geschlagen/);
  assert.ok(isBetterGhost({ date: "", marks: [1, 2, 3] }, ghost));
  assert.ok(!isBetterGhost({ date: "", marks: [1, 2] }, ghost));
  assert.ok(!isGhost({ date: "", marks: [3, 2] }));
  assert.ok(!isGhost({ date: "", marks: [] }));
});

test("marks follow the count, corrections included", () => {
  let marks: number[] = [];
  marks = markRep(marks, 1, 900);
  marks = markRep(marks, 2, 1800);
  marks = markRep(marks, 2, 2500);
  assert.deepEqual(marks, [900, 1800]);
  marks = markRep(marks, 1, 2600);
  assert.deepEqual(marks, [900]);
  assert.deepEqual(markRep(marks, 0, 0), []);
});

const nothing = {
  workouts: 0,
  bosses: 0,
  cardReviews: 0,
  quizzes: 0,
  arcadeGames: 0,
  grades: 0,
  chessRounds: 0,
  puzzleStars: 0,
  gameRounds: 0,
  battles: null,
  friends: 0,
  ownApps: 0,
  diaryDays: 0,
  capsules: 0,
  longestStreak: 0,
  tasksDone: 0,
  habitDays: 0,
};
test("abilities grow from what was done, and an unreadable part counts nothing", () => {
  const start = lifeSkills(nothing);
  assert.ok(start.every((skill) => skill.level === 1 && skill.points === 0));
  assert.deepEqual(lifeLevel(start), { level: 1, title: "Am Anfang der Reise" });
  assert.ok(lifeRewards(start).every((reward) => !reward.open));
  const trained = lifeSkills({ ...nothing, workouts: 12 });
  assert.equal(trained[0].level, 3);
  assert.equal(lifeLevel(trained).title, "Weg der Stärke");
  assert.deepEqual(
    lifeRewards(trained)
      .filter((reward) => reward.open)
      .map((reward) => reward.id),
    ["frame-strength"],
  );
  assert.equal(skillLevel(skillNeeds(7)).level, 7);
  assert.equal(skillLevel(skillNeeds(7) - 1).level, 6);
  assert.deepEqual(skillLevel(1e9), { level: 20, share: 1, left: 0 });
});

test("what is worn comes back clean from a damaged store", () => {
  assert.deepEqual(parseLifeLook('{"frame":"frame-mind","badge":"badge-mind-2"}'), {
    frame: "frame-mind",
    badge: "badge-mind-2",
  });
  assert.deepEqual(parseLifeLook('{"frame":"x\\" onload","badge":4}'), { frame: "", badge: "" });
  assert.deepEqual(parseLifeLook("{"), { frame: "", badge: "" });
});

test("muscles cool down within a week", () => {
  const now = new Date(2026, 4, 10, 18);
  const at = (days: number) => new Date(2026, 4, 10 - days, 12).toISOString();
  const states = muscleStates(
    [row("a", "pushup", 10, at(0)), row("b", "squat", 10, at(3)), row("c", "situp", 10, at(20))],
    now,
  );
  assert.deepEqual([states.chest.days, states.chest.heat, states.chest.week], [0, 1, 1]);
  assert.equal(states.thighs.days, 3);
  assert.ok(states.thighs.heat > 0 && states.thighs.heat < 1);
  assert.deepEqual([states.core.days, states.core.heat, states.core.week], [20, 0, 0]);
  assert.equal(states.back.days, null);
  assert.deepEqual(musclesOf("cali_dead_hang"), ["back", "core", "arms"]);
});

test("the body shows its front from the front and its back from behind", () => {
  const last = (angle: number, muscle: string) =>
    bodyFrom(angle).findLastIndex((shape) => shape.muscle === muscle);
  assert.ok(last(0, "chest") > last(0, "back"));
  assert.ok(last(180, "back") > last(180, "chest"));
  const seen = new Set(bodyFrom(0).map((shape) => shape.muscle));
  for (const id of MUSCLE_IDS) assert.ok(seen.has(id), id);
});

test("a capsule opens on its day and not before", () => {
  assert.equal(capsuleDate("year", "2028-02-29"), "2029-02-28");
  assert.equal(capsuleDate("month", "2026-01-31"), "2026-02-28");
  assert.equal(capsuleDate("half", "2026-10-15"), "2027-04-15");
  assert.equal(capsuleDate("day", "2026-12-31"), "2027-01-01");
  const row = { opens: "2027-05-01", opened: "" };
  assert.equal(capsuleState(row, "2027-04-30").text, "Noch 1 Tag");
  assert.equal(capsuleState(row, "2027-05-01").id, "ready");
  assert.equal(capsuleState({ ...row, opened: "2027-05-02" }, "2027-05-02").id, "opened");
});

const now = "2026-05-02T10:00:00.000Z";
const mia = { boss: "sofa", team: "aaaaaa", by: "miamia", who: "Mia 🦊", damage: 20 } as const;

test("friends' hits count in the same fight, and an old message takes nothing away", () => {
  const joined = joinHits([], `Kämpf mit: ${hitCode(mia)}`, "me", now);
  assert.ok("start" in joined);
  assert.deepEqual(joined.names, ["Mia 🦊"]);
  const row = { ...joined.start, id: "1" };
  assert.ok(isAloRow("boss", row));
  const fight = bossFight(row, [{ id: "a", exercise_id: "pushup", count: 15, created_at: now }]);
  assert.deepEqual([fight.own, fight.damage, fight.beaten], [15, 35, false]);
  const later = joinHits([row], hitCode({ ...mia, damage: 45 }), "me", now);
  assert.ok("change" in later);
  assert.equal(later.change.friends?.length, 1);
  const again = joinHits([{ ...row, ...later.change }], hitCode(mia), "me", now);
  assert.equal("change" in again && again.change.friends?.[0].damage, 45);
  // Two people of the same name, both from one pasted chat.
  const twin = hitCode({ ...mia, by: "twin00", damage: 5 });
  const both = joinHits([row], `${hitCode(mia)}\n${twin}`, "me", now);
  assert.equal("change" in both && both.change.friends?.length, 2);
});

test("messages of another fight, of oneself and with mistakes change nothing", () => {
  const start = joinHits([], hitCode(mia), "me", now);
  assert.ok("start" in start);
  const row = { ...start.start, id: "1" };
  const problem = (rows: BossRow[], text: string) => {
    const result = joinHits(rows, text, "me", now);
    return "problem" in result ? result.problem : "";
  };
  assert.match(problem([], "Hallo"), /keine Treffer/);
  assert.match(problem([], hitCode(mia).replace("-20-", "-90-")), /keine Treffer/);
  assert.match(problem([], hitCode({ ...mia, by: bossMark("me") })), /eigene/);
  assert.match(problem([row], hitCode({ ...mia, boss: "golem" })), /Ausreden-Golem/);
  assert.match(problem([row], hitCode({ ...mia, team: "bbbbbb" })), /anderen gemeinsamen/);
  assert.match(problem([{ ...row, beaten: now }], hitCode(mia)), /schon gewonnen/);
});

test("two who invite each other at the same time end up in one fight", () => {
  const own = (team: string) => ({
    id: "1",
    boss: "sofa" as const,
    since: now,
    seen: 0,
    beaten: "",
    team,
  });
  const a = joinHits([own("aaaaaa")], hitCode({ ...mia, team: "bbbbbb" }), "me", now);
  const b = joinHits([own("bbbbbb")], hitCode({ ...mia, team: "aaaaaa" }), "me", now);
  assert.ok("change" in a && "change" in b);
  assert.equal(a.change.team, b.change.team);
});
