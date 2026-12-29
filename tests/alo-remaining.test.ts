import test from "node:test";
import assert from "node:assert/strict";
import {
  privatePlans,
  planTraining,
  planTask,
  planReply,
  roundInvite,
  invitedRounds,
} from "../src/lib/nexus-private-plans";
import { clubPlanEntries, encodeClubPlan } from "../src/lib/club-planning";
import { routineDraft } from "../src/lib/alo-personal-training";
import { upcomingCalendarEntries } from "../src/lib/alo-calendar";
import { localDocumentDigest } from "../src/lib/mira-document-workspace";
import { taskPins } from "../src/lib/alo-search-favorites";
import type { LocalMessage } from "../src/lib/local-chat";
const id = (n: number) => "12345678-1234-4234-8123-" + String(n).padStart(12, "0");
const msg = (n: number, user_id: string, content: string): LocalMessage => ({
  id: id(n),
  room_id: null,
  conversation_id: "dm",
  edited_at: null,
  reply_to_id: null,
  created_at: new Date(1800000000000 + n * 1000).toISOString(),
  user_id,
  content,
});
const source = msg(1, "a", "Matten mitbringen");
const assign = msg(2, "a", planTask(id(1))!);
const accept = msg(3, "b", planReply(id(2), true)!);
const plans = (...rows: LocalMessage[]) => privatePlans(rows, "dm", "a", "b").plans;
test("098 private task references the original, only the recipient can accept", () => {
  assert.equal(plans(source, assign, accept)[0].accepted, true);
  assert.equal(plans(source, assign)[0].title, source.content);
  assert.deepEqual(plans(assign, accept), []);
  assert.deepEqual(plans({ ...source, conversation_id: "other" }, assign), []);
  for (const row of [
    { ...accept, user_id: "a" },
    { ...accept, user_id: "c" },
    { ...accept, edited_at: "now" },
    { ...accept, room_id: "public" },
    { ...accept, conversation_id: "another" },
    { ...accept, created_at: source.created_at },
  ])
    assert.equal(plans(source, assign, row)[0].accepted, null);
});
test("108 training uses absolute time and the first confirmed reply", () => {
  const date = new Date("2027-03-28T15:00:00+02:00");
  const training = msg(2, "a", planTraining(date, "Laufen")!);
  assert.equal(plans(training, accept)[0].at?.toISOString(), "2027-03-28T13:00:00.000Z");
  assert.equal(
    plans(training, msg(4, "b", planReply(id(2), true)!), {
      ...accept,
      content: planReply(id(2), false)!,
    })[0].accepted,
    false,
  );
  assert.equal(planTraining(new Date(NaN), "Laufen"), null);
  assert.equal(planTraining(date, "Titel\nZusage"), null);
});
test("116 round invites require exact DM, UUID and participant", () => {
  const r = msg(5, "a", roundInvite(id(8))!);
  assert.deepEqual([...invitedRounds([r, r], "dm", "b", "a")], [id(8)]);
  assert.equal(invitedRounds([r], "other", "a", "b").size, 0);
  assert.equal(invitedRounds([r], "dm", "b", "c").size, 0);
  assert.equal(roundInvite("https://example.org"), null);
});
test("112 only public approved app identifiers", () => {
  const item = { type: "collection", contentKind: "app", title: "Laufen", value: "run" } as const;
  assert.ok(encodeClubPlan(item));
  for (const value of ["admin", "/admin", "run?user=1", "https://example.org"])
    assert.equal(encodeClubPlan({ ...item, value }), null);
});
test("115 a club member cannot supersede another author's appointment", () => {
  const plan = {
    type: "calendar",
    title: "Training",
    category: "training",
    at: source.created_at,
  } as const;
  const first = {
    id: id(1),
    kind: "text",
    body: encodeClubPlan(plan)!,
    created_at: source.created_at,
    user_id: id(8),
  };
  const edit = {
    ...first,
    id: id(2),
    body: encodeClubPlan({ ...plan, replaces: first.id, title: "Neu" })!,
    created_at: accept.created_at,
  };
  assert.deepEqual(
    clubPlanEntries([edit, first]).map((e) => e.row.id),
    [edit.id],
  );
  assert.equal(clubPlanEntries([first, { ...edit, user_id: id(7) }]).length, 2);
});
test("021 today's remaining personal calendar includes current minute", () => {
  const rows = ["10:00", "10:01", "12:10"].map((time) => ({
    time,
    id: time,
    date: "2027-01-01",
    title: "Training",
  }));
  assert.deepEqual(upcomingCalendarEntries(rows, new Date(2027, 0, 1, 10, 1)), rows.slice(1));
  assert.equal(upcomingCalendarEntries(rows, new Date(2027, 0, 2)).length, 0);
});
test("056 local summary extracts only original sentences, in order and bounded", () => {
  const text = "Erster Punkt. Weitere Planung. Planung am Montag. Letzte Planung.";
  const lines = localDocumentDigest(text);
  assert.equal(lines.length, 3);
  assert.ok(lines.every((line) => text.includes(line)));
  assert.deepEqual(localDocumentDigest(" "), []);
  assert.ok(localDocumentDigest("a".repeat(9000))[0].length <= 220);
});
test("037 task pins reject malformed values or content", () => {
  assert.deepEqual(taskPins(JSON.stringify([id(1), id(1), "private note", { title: "abc" }])), [
    id(1),
  ]);
  assert.deepEqual(taskPins("not JSON"), []);
});
test("194 invalid draft data does not become a routine", () => {
  const draft = {
    planName: "Dienstag",
    selected: "pushup",
    target: 15,
    rest: 0,
    rounds: 2,
    moves: [{ name: "Plank", unit: "seconds", exerciseId: "plank", target: 20 }],
  };
  assert.deepEqual(routineDraft(draft), draft);
  for (const patch of [{ rounds: 0 }, { rest: 601 }, { target: NaN }, { moves: [{ target: 999 }] }])
    assert.equal(routineDraft({ ...draft, ...patch }), null);
});

test("193/194 restored progress retains absolute pause and offline plan has no active markup", async () => {
  const { parseActiveRoutine, printableRoutine, activeRoutineKey } =
    await import("../src/lib/alo-personal-training");
  const routine = {
    id: "routine:test",
    name: "Plan",
    rounds: 2,
    restSeconds: 30,
    moves: [{ name: "Plank", unit: "seconds" as const, exerciseId: "plank", target: 15 }],
  };
  const saved = { routine, completed: 1, pauseEnd: 1800000000000 };
  assert.deepEqual(parseActiveRoutine(JSON.stringify(saved)), saved);
  assert.throws(() => parseActiveRoutine(JSON.stringify({ ...saved, completed: 3 })));
  assert.throws(() => parseActiveRoutine("broken"));
  assert.notEqual(activeRoutineKey("A"), activeRoutineKey("B"));
  const html = printableRoutine(routine);
  assert.equal(html.match(/type="checkbox"/g)?.length, 2);
  assert.doesNotMatch(html, /<script|<form|https?:|localStorage/i);
});
