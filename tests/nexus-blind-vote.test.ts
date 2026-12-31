import assert from "node:assert/strict";
import test from "node:test";
import {
  asBlindVoteClient,
  listBlindPolls,
  parseBlindPolls,
  submitBlindVote,
} from "../src/lib/nexus-blind-vote.ts";
const id = "00000000-0000-4000-8000-000000000021";
const base = {
  id,
  question: "Schach?",
  mine: true,
  closed: false,
  expired: false,
  voted: false,
  yes: null,
  no: null,
};
test("blind poll parser rejects early or small tally and strips unknown individual fields", () => {
  assert.deepEqual(parseBlindPolls([{ ...base, individualVotes: [{ choice: true }] }]), [base]);
  assert.equal(parseBlindPolls([{ ...base, yes: 2, no: 1 }]), null);
  assert.equal(parseBlindPolls([{ ...base, closed: true, yes: 1, no: 1 }]), null);
  assert.deepEqual(parseBlindPolls([{ ...base, closed: true, yes: 3, no: 0 }]), [
    { ...base, closed: true, yes: 3, no: 0 },
  ]);
  assert.equal(parseBlindPolls([base, base]), null);
});
test("stale account responses do not enter the current account and calls require owner scope", async () => {
  let current = true;
  const calls: unknown[] = [];
  const client = asBlindVoteClient({
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      current = false;
      return { data: [base], error: null };
    },
  });
  const scope = { owner: "a", conversation: "group", current: () => current };
  assert.equal(await listBlindPolls(client, scope), null);
  assert.equal(await submitBlindVote(client, scope, { kind: "cast", id, choice: true }), false);
  assert.deepEqual(calls, [
    ["alo_nexus_blind_vote_list", { p_expected_user: "a", p_conversation: "group" }],
  ]);
});
