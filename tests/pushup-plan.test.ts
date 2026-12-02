/**
 * Alo 1.237: Push-Up-Wochenplan - ehrliche Progression aus dem echten Test.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatPushupWeekLine,
  pushupPlanIsProgressive,
  pushupWeekPlan,
} from "../src/lib/pushup-plan";
import { MAX_REPS_LIMIT } from "../src/lib/personal-tests";

describe("pushup-plan", () => {
  it("baut aus dem Test-Maximum drei steigende Wochen mit 90 s Pause", () => {
    const plan = pushupWeekPlan(40);
    assert.ok(typeof plan !== "string");
    if (typeof plan === "string") return;
    assert.equal(plan.baseReps, 40);
    assert.equal(plan.weeks.length, 3);
    assert.deepEqual(
      plan.weeks.map((w) => w.repsPerSet),
      [20, 26, 32],
    );
    for (const week of plan.weeks) {
      assert.equal(week.sets, 3);
      assert.equal(week.restSeconds, 90);
    }
    assert.ok(pushupPlanIsProgressive(plan));
    assert.match(plan.disclaimer, /Kein medizinischer Rat/);
  });

  it("rundet ehrlich und lässt keine 0-Wiederholungen zu", () => {
    const plan = pushupWeekPlan(7);
    assert.ok(typeof plan !== "string");
    if (typeof plan === "string") return;
    // 7 * 0.5 = 3.5 -> 4; 7 * 0.65 = 4.55 -> 5; 7 * 0.8 = 5.6 -> 6
    assert.deepEqual(
      plan.weeks.map((w) => w.repsPerSet),
      [4, 5, 6],
    );
  });

  it("gibt bei weniger als 5 Wiederholungen einen ehrlichen Hinweis statt eines Plans", () => {
    const result = pushupWeekPlan(3);
    assert.equal(typeof result, "string");
    assert.match(result as string, /Noch nicht genug Basis/);
  });

  it("lehnt ungültige Eingaben ab und deckelt auf die RepTest-Grenze", () => {
    assert.equal(typeof pushupWeekPlan(0), "string");
    assert.equal(typeof pushupWeekPlan(-1), "string");
    assert.equal(typeof pushupWeekPlan(2.5), "string");
    assert.equal(typeof pushupWeekPlan(null), "string");
    assert.equal(typeof pushupWeekPlan(Number.NaN), "string");
    const maxed = pushupWeekPlan(MAX_REPS_LIMIT + 500);
    assert.ok(typeof maxed !== "string");
    if (typeof maxed === "string") return;
    assert.equal(maxed.baseReps, MAX_REPS_LIMIT);
  });

  it("Formatzeile nennt Sätze, Wiederholungen und Pause", () => {
    assert.equal(
      formatPushupWeekLine({ week: 1, sets: 3, repsPerSet: 20, restSeconds: 90 }),
      "3 × 20 Wdh. · 90 s Pause",
    );
  });
});
