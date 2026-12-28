import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLUB_PLAN_PREFIX,
  encodeClubPlan,
  parseClubPlan,
  clubPlanEntries,
  clubChallengeRoster,
  safeClubLink,
} from "../src/lib/club-planning";
import type { ClubPlan, ClubPlanRow } from "../src/lib/club-planning";

const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  id = "33333333-3333-4333-8333-333333333333";
const until = "2027-01-03T00:00:00.000Z";
const row = (
  index: number,
  user_id: string,
  plan: ClubPlan,
  created_at = "2027-01-02T00:00:00.000Z",
): ClubPlanRow => ({
  id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  user_id,
  kind: "text",
  body: encodeClubPlan(plan)!,
  created_at,
});
test("club post protocol is bounded, validates dates and never accepts arbitrary game IDs", () => {
  const plan = {
    type: "calendar",
    title: "Schachabend",
    at: until,
    category: "game",
    gameId: "chess",
  } as const;
  assert.deepEqual(parseClubPlan(encodeClubPlan(plan)!), plan);
  assert.equal(encodeClubPlan({ ...plan, gameId: "https://bad.test" }), null);
  assert.equal(encodeClubPlan({ ...plan, at: "2027-02-30T00:00:00.000Z" }), null);
  assert.equal(
    parseClubPlan(CLUB_PLAN_PREFIX + '{"type":"calendar","title":"<script>","at":"bad"}'),
    null,
  );
  assert.equal(
    encodeClubPlan({ type: "collection", title: "x", contentKind: "note", value: "a".repeat(181) }),
    null,
  );
});
test("collection links are HTTPS only and never credentials or active URLs", () => {
  assert.equal(safeClubLink("https://example.test/a"), true);
  for (const link of [
    "javascript:alert(1)",
    "http://example.test",
    "https://u:p@example.test",
    "https://example.test/a b",
  ])
    assert.equal(safeClubLink(link), false);
  assert.equal(
    encodeClubPlan({
      type: "collection",
      title: "x",
      contentKind: "link",
      value: "data:text/html,test",
    }),
    null,
  );
});
test("only previously accepted in-period self-reports contribute; withdrawals are respected", () => {
  const challenge = {
    ...row(0, a, { type: "challenge", title: "Heute bewegen", until }, "2027-01-01T00:00:00.000Z"),
    id,
  };
  const status = (state: "accepted" | "done" | "withdrawn") =>
    ({ type: "participation", planId: id, state }) as const;
  const events = clubPlanEntries([
    challenge,
    row(1, b, status("done")),
    row(2, a, status("accepted")),
    row(3, a, status("done")),
    row(4, b, status("accepted")),
    row(5, b, status("withdrawn")),
    row(6, b, status("accepted"), "2027-01-04T00:00:00.000Z"),
    { ...row(7, b, status("accepted")), kind: "system" },
  ]);
  assert.deepEqual([...clubChallengeRoster(events, id)], [[a, "done"]]);
  assert.equal(clubChallengeRoster(events, "missing").size, 0);
});
