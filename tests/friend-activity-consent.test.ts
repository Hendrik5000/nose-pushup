import test from "node:test";
import assert from "node:assert/strict";
import {
  readActivityConsent,
  writeActivityConsent,
  type ActivityConsentGateway,
} from "../src/lib/friend-activity-consent.ts";

const scope = { ownerId: "owner", epoch: 7, workoutId: "workout" };
function fixture() {
  let owner = { id: "owner", epoch: 7 };
  let authed = { id: "owner", is_anonymous: false };
  let choice: boolean | null = false;
  let mismatch = false;
  const calls: string[] = [];
  const api: ActivityConsentGateway = {
    currentOwner: () => owner,
    authenticatedUser: async () => authed,
    rpc: async (name, args) => {
      calls.push(name);
      assert.equal(args.p_workout, scope.workoutId);
      if (name === "set_activity_summary_share") {
        assert.equal(typeof args.p_include, "boolean");
        if (!mismatch) choice = args.p_include as boolean;
        return args.p_include;
      }
      return choice;
    },
  };
  return {
    api,
    calls,
    change: (id: string, epoch: number) => (owner = { id, epoch }),
    guest: () => (authed = { id: "owner", is_anonymous: true }),
    unshare: () => (choice = null),
    failReadback: () => (mismatch = true),
  };
}
test("a read has no write; explicit on and revoke require confirmed readback", async () => {
  const f = fixture();
  assert.equal(await readActivityConsent(f.api, scope), false);
  assert.deepEqual(f.calls, ["get_activity_summary_choice"]);
  assert.equal(await writeActivityConsent(f.api, scope, true), true);
  assert.equal(await writeActivityConsent(f.api, scope, false), false);
  assert.equal(f.calls.filter((x) => x === "set_activity_summary_share").length, 2);
});
test("private/club and old or anonymous sessions cannot issue a write", async () => {
  const f = fixture();
  f.unshare();
  await assert.rejects(writeActivityConsent(f.api, scope, true), /nicht für Freunde/);
  f.change("other", 8);
  await assert.rejects(readActivityConsent(f.api, scope), /Konto gewechselt/);
  f.change("owner", 9);
  await assert.rejects(writeActivityConsent(f.api, scope, true), /Konto gewechselt/);
  f.change("owner", 7);
  f.guest();
  await assert.rejects(writeActivityConsent(f.api, scope, true), /registriertes Konto/);
  assert.deepEqual(f.calls, ["get_activity_summary_choice"]);
});
test("a stale optimistic response is not a confirmed grant", async () => {
  const f = fixture();
  f.failReadback();
  await assert.rejects(writeActivityConsent(f.api, scope, true), /nicht bestätigt/);
});
test("a delayed response after A/B/A account epoch changes is not displayed", async () => {
  const f = fixture();
  const original = f.api.rpc;
  f.api.rpc = async (...args) => {
    const result = await original(...args);
    f.change("other", 8);
    f.change("owner", 9);
    return result;
  };
  await assert.rejects(readActivityConsent(f.api, scope), /Konto gewechselt/);
});

test("summary refuses another identity, missing data stays missing, and counts are not mixed", async () => {
  const { readActivitySummary, parseActivitySummary } =
    await import("../src/lib/friend-activity-consent.ts");
  const target = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  const f = fixture();
  f.api.rpc = async (name, args) => {
    assert.equal(name, "friend_activity_summary");
    assert.equal(args.p_friend, target);
    assert.equal(args.p_days, 7);
    return [{ user_id: target, sessions: "2", recorded_repetitions: 999 }];
  };
  assert.deepEqual(await readActivitySummary(f.api, scope, 7, target), {
    userId: target,
    sessions: 2,
  });
  f.api.rpc = async () => [];
  assert.equal(await readActivitySummary(f.api, scope, 7, target), null);
  f.api.rpc = async () => [{ user_id: other, sessions: 3 }];
  await assert.rejects(readActivitySummary(f.api, scope, 7, target), /nicht lesbar/);
  assert.throws(() => parseActivitySummary([{ user_id: target, sessions: -1 }]));
  assert.throws(() => parseActivitySummary([{ user_id: target, sessions: "Infinity" }]));
  assert.throws(
    () => parseActivitySummary(Array(201).fill({ user_id: target, sessions: 1 })),
    /unvollständig/,
  );
});

test("comparison only includes server-authorized known friend identities, no invented zero or ranking", async () => {
  const { readActivityComparison } = await import("../src/lib/friend-activity-consent.ts");
  const target = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  const f = fixture();
  f.api.rpc = async (_, args) => {
    assert.equal(args.p_friend, null);
    return [{ user_id: target, sessions: 2 }];
  };
  assert.deepEqual(
    await readActivityComparison(f.api, scope, 7, [
      { id: target, displayName: "Freund" },
      { id: other, displayName: "Nicht geteilt" },
    ]),
    [{ userId: target, displayName: "Freund", sessions: 2 }],
  );
  await assert.rejects(readActivityComparison(f.api, scope, 7, []), /nicht bestätigt/);
});

test("feed operations never start for an incorrect identity; late account-switch results reject", async () => {
  const { runScopedActivity } = await import("../src/lib/friend-activity-consent.ts");
  const f = fixture();
  let called = 0;
  f.change("other", 8);
  await assert.rejects(
    runScopedActivity(f.api, scope, async () => ++called),
    /Konto gewechselt/,
  );
  assert.equal(called, 0);
  f.change("owner", 7);
  await assert.rejects(
    runScopedActivity(f.api, scope, async () => {
      f.change("other", 8);
      f.change("owner", 9);
      return ++called;
    }),
    /Konto gewechselt/,
  );
  assert.equal(called, 1);
});

test("extra controls are enabled only by a current authenticated capability, not a local flag", async () => {
  const { readActivityReadiness } = await import("../src/lib/friend-activity-consent.ts");
  const f = fixture();
  f.api.rpc = async () => {
    throw Error("missing");
  };
  assert.equal(await readActivityReadiness(f.api, scope), false);
  f.api.rpc = async () => "1";
  assert.equal(await readActivityReadiness(f.api, scope), false);
  f.api.rpc = async (name, args) => {
    assert.equal(name, "friend_activity_summary_ready");
    assert.deepEqual(args, {});
    return 1;
  };
  assert.equal(await readActivityReadiness(f.api, scope), true);
  f.guest();
  assert.equal(await readActivityReadiness(f.api, scope), false);
});

test("157 filtered sessions require a versioned server and matching discipline on every row", async () => {
  const { readActivityComparison } = await import("../src/lib/friend-activity-consent.ts");
  const f = fixture(),
    id = "00000000-0000-4000-8000-000000000001";
  let version = 1,
    exercise = "plank",
    calls = 0;
  f.api.rpc = async (name, args) => {
    if (name === "friend_activity_summary_ready") return version;
    assert.equal(name, "friend_activity_by_exercise");
    assert.deepEqual(args, { p_days: 7, p_exercise: "pushup" });
    calls++;
    return [{ user_id: id, sessions: 2, exercise_id: exercise }];
  };
  const load = () =>
    readActivityComparison(f.api, scope, 7, [{ id, displayName: "Ada" }], "pushup");
  await assert.rejects(load);
  assert.equal(calls, 0);
  version = 2;
  await assert.rejects(load);
  exercise = "pushup";
  assert.equal((await load())[0].sessions, 2);
});
