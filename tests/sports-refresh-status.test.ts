import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmedSportsRefresh,
  isSportsResponseValid,
  sportsRefreshLabel,
} from "../src/lib/sports-refresh-status";

test("empty response collections are valid but broken and unknown responses are not", () => {
  for (const v of [[], [{ matchID: 1 }]]) assert.equal(isSportsResponseValid(v, "array"), true);
  assert.equal(isSportsResponseValid({ events: null }, "events"), true);
  assert.equal(isSportsResponseValid({ table: [] }, "table"), true);
  for (const v of [null, {}, { events: "error" }])
    assert.equal(isSportsResponseValid(v, "events"), false);
  assert.equal(isSportsResponseValid({ error: "unavailable" }, "array"), false);
});
test("failed refresh retains last confirmed time independently per competition", () => {
  const first = confirmedSportsRefresh({}, "bl1", true, 1_000_000);
  const two = confirmedSportsRefresh(first, "bl2", true, 2_000_000);
  const failed = confirmedSportsRefresh(two, "bl1", false, 3_000_000);
  assert.equal(failed, two);
  assert.equal(failed.bl1.confirmedAt, 1_000_000);
  assert.equal(failed.bl2.confirmedAt, 2_000_000);
  assert.match(sportsRefreshLabel(failed.bl1, false, false), /nicht aktuell/);
  assert.match(sportsRefreshLabel(failed.bl1, false, true), /wird aktualisiert/);
  assert.doesNotMatch(sportsRefreshLabel(failed.bl2, true, false), /nicht aktuell/);
  assert.match(sportsRefreshLabel(undefined, false, false), /Noch keine vollständige/);
});
