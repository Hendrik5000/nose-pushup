import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARCADE_GAMES,
  arcadeStreak,
  chance,
  gameOfDay,
  logicRows,
  oddPoints,
  quizOf,
  rankOf,
  reactPoints,
  readResult,
  resultCode,
  shuffled,
  sumOf,
  timingPoints,
} from "../src/lib/arcade";
import { SKILL_IDS, skillLevel, skillNeeds, type LifeSkill } from "../src/lib/life-rpg";
import { skyAt, WORLD, worldOf, worldReach } from "../src/lib/world";

test("every day has one game, and each comes once a week", () => {
  const week = ["01", "02", "03", "04", "05", "06", "07"].map((day) => gameOfDay(`2026-06-${day}`));
  assert.deepEqual([...week].sort(), Object.keys(ARCADE_GAMES).sort());
  assert.equal(gameOfDay("2026-06-01"), gameOfDay("2026-06-08"));
});

test("the same day gives everybody the same tasks", () => {
  assert.deepEqual(quizOf("2026-06-01"), quizOf("2026-06-01"));
  assert.notDeepEqual(quizOf("2026-06-01"), quizOf("2026-06-02"));
  assert.deepEqual(logicRows("a"), logicRows("a"));
  assert.deepEqual(shuffled([1, 2, 3, 4], chance("x")), shuffled([1, 2, 3, 4], chance("x")));
});

test("questions have four different answers and one right one", () => {
  for (let day = 0; day < 60; day++)
    for (const { answers, right, text } of [...quizOf(`q${day}`), ...logicRows(`l${day}`)]) {
      assert.equal(new Set(answers).size, 4, text);
      assert.ok(right >= 0 && right < 4, text);
    }
  // The rows really follow their rule: the first five decide the sixth.
  const row = logicRows("rule").find(({ text }) => {
    const n = text.split(", ").slice(0, 5).map(Number);
    return n.every((value, i) => !i || value - n[i - 1] === n[1] - n[0]);
  })!;
  const n = row.text.split(", ").slice(0, 5).map(Number);
  assert.equal(Number(row.answers[row.right]), n[4] + n[1] - n[0]);
});

test("sums are never negative and always right", () => {
  const next = chance("sums");
  for (let turn = 0; turn < 200; turn++) {
    const { text, result } = sumOf(next, turn % 20);
    const [a, sign, b] = text.split(" ");
    const real = { "+": +a + +b, "−": +a - +b, "×": +a * +b }[sign];
    assert.equal(result, real);
    assert.ok(result >= 0);
  }
});

test("points stay between nothing and a hundred", () => {
  assert.equal(reactPoints([150, 180, 200]), 100);
  assert.equal(reactPoints([999, 999, 999]), 0);
  assert.equal(timingPoints([0, 0, 0]), 100);
  assert.equal(timingPoints([1, 1, 1]), 0);
  assert.equal(oddPoints(50), 100);
});

test("a result travels inside a message and typing mistakes are found", () => {
  const row = { kind: "duel", day: "2026-06-01", scores: [80, 7, 100, 0], who: "Jörg 🦊" } as const;
  const code = resultCode({ ...row, scores: [...row.scores] });
  assert.deepEqual(readResult(`Spiel dagegen: ${code} Bis später!`), row);
  assert.equal(readResult(code.replace("-80.", "-90.")), null);
  assert.equal(readResult("ALOD-20260601-1.2.3-abc-1"), null);
  assert.equal(readResult("Hallo"), null);
  for (const who of ["Mia", "ÿÿÿ", "???", "a>b?c", "L"]) {
    const single = { kind: "game", day: "2026-06-01", scores: [55], who } as const;
    assert.deepEqual(readResult(resultCode({ ...single, scores: [55] })), single);
  }
});

test("everybody stands once in the ranking, with the best result", () => {
  const row = (who: string, score: number, day = "2026-06-01") => ({
    id: who + score,
    kind: "game" as const,
    day,
    scores: [score],
    who,
  });
  const rows = [row("", 40), row("Mia", 70), row("Mia", 60), row("Tom", 90, "2026-05-31")];
  assert.deepEqual(
    rankOf(rows, "game", "2026-06-01").map(({ who, scores }) => [who, scores[0]]),
    [
      ["Mia", 70],
      ["", 40],
    ],
  );
  assert.equal(arcadeStreak([row("", 1), row("", 1, "2026-05-31")], "2026-06-02"), 2);
  assert.equal(arcadeStreak([row("Mia", 1)], "2026-06-01"), 0);
});

const skills = (level: number) =>
  SKILL_IDS.map((id): LifeSkill => ({
    id,
    points: skillNeeds(level),
    sources: [],
    ...skillLevel(skillNeeds(level)),
  }));
test("the world grows with every level and stays on its island", () => {
  assert.equal(worldOf(skills(1)).length, 6);
  assert.equal(worldOf(skills(20)).length, 120);
  assert.deepEqual(worldOf(skills(5)), worldOf(skills(5)));
  for (const level of [1, 6, 20]) {
    const reach = worldReach(skills(level));
    assert.ok(reach < 175);
    for (const { x, y } of worldOf(skills(level)))
      assert.ok(Math.hypot((x - WORLD.x) / reach, (y - WORLD.y) / reach / WORLD.flat) < 1);
  }
  assert.deepEqual([3, 7, 12, 19, 22].map(skyAt), ["night", "morning", "day", "evening", "night"]);
});
