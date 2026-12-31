import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  gameSaveKnownRevision,
  gameSaveRevision,
  guardedGameCloudCall,
  parseGameCloudRead,
} from "../src/lib/game-cloud-owner";

test("game save metadata is bounded and malformed replies are not empty slots", () => {
  assert.equal(gameSaveKnownRevision("0"), 0);
  assert.equal(gameSaveKnownRevision("12"), 12);
  for (const raw of ["NaN", "1.4", "-1", "1e3", "2147483648", null])
    assert.equal(gameSaveKnownRevision(raw), 0);
  assert.equal(gameSaveRevision(2147483647), 2147483647);
  assert.equal(parseGameCloudRead([]), false);
  assert.deepEqual(
    parseGameCloudRead([{ revision: 2, data: { save: 1 }, updated_at: "2026-01-01T00:00:00Z" }]),
    { revision: 2, data: { save: 1 }, updated_at: "2026-01-01T00:00:00Z" },
  );
  for (const value of [
    null,
    {},
    [{ revision: 0, data: {}, updated_at: "invalid" }],
    [{ revision: 1, updated_at: "2026-01-01" }],
    [{}, {}],
  ])
    assert.throws(() => parseGameCloudRead(value));
});
test("account lease rejects stale requests and late responses, including A to B to A", async () => {
  let owner = "A",
    epoch = 1,
    calls = 0;
  const lease = () => owner === "A" && epoch === 1;
  let finish!: (value: unknown) => void;
  const response = new Promise((resolve) => {
    finish = resolve;
  });
  const pending = guardedGameCloudCall(lease, () => {
    calls++;
    return response;
  });
  owner = "B";
  epoch++;
  owner = "A";
  epoch++;
  finish({ save: "old" });
  await assert.rejects(pending, /Konto hat gewechselt/);
  await assert.rejects(
    guardedGameCloudCall(lease, async () => {
      calls++;
      return null;
    }),
  );
  assert.equal(calls, 1);
});
test("save UI passes expected owner on reads and writes and keys the slot to account epoch", () => {
  const source = readFileSync("src/components/social/GameCloudSave.tsx", "utf8");
  assert.match(
    source,
    /useSyncExternalStore\(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch\)/,
  );
  assert.match(source, /"game_save_read_for_owner",\s*\{\s*p_expected_user: userId/);
  assert.match(source, /"game_save_write_for_owner",\s*\{\s*p_expected_user: userId/);
  assert.match(
    source,
    /if \(!current\(\)\) throw Error\("Konto hat gewechselt\."\);\s*if \(!onFetched/,
  );
});
