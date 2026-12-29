import test from "node:test";
import assert from "node:assert/strict";
import { setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
import {
  personalChallengeWeek,
  personalChallengeProgress,
  createPersonalChallenge,
  readPersonalChallenges,
  setPersonalChallengeStep,
  removePersonalChallenge,
} from "../src/lib/alo-personal-challenges.ts";
test("local ISO week across year rollover and daylight saving change", () => {
  assert.deepEqual(personalChallengeWeek(new Date(2026, 11, 31, 23, 59)), {
    weekStart: "2026-12-28",
    weekEnd: "2027-01-03",
  });
  assert.deepEqual(personalChallengeWeek(new Date(2027, 2, 28, 12)), {
    weekStart: "2027-03-22",
    weekEnd: "2027-03-28",
  });
});
test("private goals, independent steps, idempotent updates, historical preservation and account isolation", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const date = new Date(2026, 11, 28, 12);
    const [challenge] = createPersonalChallenge(
      "one",
      epoch,
      "Meine Woche",
      ["Spazieren", "Dehnen"],
      date,
    );
    assert.deepEqual(personalChallengeProgress(challenge), { completed: 0, total: 2, percent: 0 });
    assert.throws(() => createPersonalChallenge("one", epoch, "Meine Woche", ["Dehnen"], date));
    assert.throws(() => createPersonalChallenge("one", epoch, "Anderes", ["A", "a"], date));
    const [changed] = setPersonalChallengeStep(
      "one",
      epoch,
      challenge.id,
      challenge.steps[0].id,
      true,
      date,
    );
    assert.equal(personalChallengeProgress(changed).percent, 50);
    const [again] = setPersonalChallengeStep(
      "one",
      epoch,
      challenge.id,
      challenge.steps[0].id,
      true,
      new Date(2026, 11, 29, 12),
    );
    assert.equal(again.steps[0].completedOn, "2026-12-28");
    const [completed] = setPersonalChallengeStep(
      "one",
      epoch,
      challenge.id,
      challenge.steps[1].id,
      true,
      date,
    );
    assert.equal(personalChallengeProgress(completed).percent, 100);
    assert.throws(() =>
      setPersonalChallengeStep(
        "one",
        epoch,
        challenge.id,
        challenge.steps[0].id,
        false,
        new Date(2027, 0, 4),
      ),
    );
    assert.throws(() =>
      createPersonalChallenge(
        "one",
        epoch,
        "Neue Woche",
        ["A"],
        new Date(2027, 0, 4),
        "2026-12-28",
      ),
    );
    assert.equal(readPersonalChallenges("one", epoch)[0].steps[0].completedOn, "2026-12-28");
    setAloOwner("two");
    assert.deepEqual(readPersonalChallenges("two", getAloOwnerEpoch()), []);
    assert.throws(() => removePersonalChallenge("one", epoch, challenge.id));
    setAloOwner("one");
    assert.equal(readPersonalChallenges("one", getAloOwnerEpoch()).length, 1);
    assert.throws(() => removePersonalChallenge("one", epoch, challenge.id));
    assert.equal(removePersonalChallenge("one", getAloOwnerEpoch(), challenge.id).length, 0);
  } finally {
    setAloOwner(null);
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
