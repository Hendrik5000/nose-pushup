import assert from "node:assert/strict";
import test from "node:test";
import {
  groupNexusAlbums,
  groupNexusDays,
  groupNexusReactions,
  isNexusEmojiOnly,
  nexusHue,
  toggleNexusReaction,
  trackNexusArrivals,
  type NexusArrivals,
} from "../src/lib/nexus-bubbles.ts";
import { nexusDayName } from "../src/lib/nexus-conversation-view.ts";
import type { LocalMessage } from "../src/lib/local-chat.ts";

const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const message = (id: string, user_id: string, created_at: string) =>
  ({ id, user_id, created_at, content: id }) as LocalMessage;

test("messages of one person within ten minutes form one block with two ends", () => {
  const days = groupNexusDays([
    message("a", "lea", at(20, 10, 0)),
    message("b", "lea", at(20, 10, 4)),
    message("c", "lea", at(20, 10, 9)),
    message("d", "lea", at(20, 10, 30)),
    message("e", "ben", at(20, 10, 31)),
  ]);
  assert.equal(days.length, 1);
  assert.deepEqual(
    days[0].bubbles.map(({ first, last }) => [first, last]),
    [
      [true, false],
      [false, false],
      [false, true],
      [true, true],
      [true, true],
    ],
  );
});

test("a new day starts a new block and a new section, even one minute later", () => {
  const days = groupNexusDays([
    message("a", "lea", at(20, 23, 59)),
    message("b", "lea", at(21, 0, 0)),
  ]);
  assert.deepEqual(
    days.map((day) => day.bubbles.map(({ message: item }) => item.id)),
    [["a"], ["b"]],
  );
  assert.ok(days[0].bubbles[0].last && days[1].bubbles[0].first);
  assert.deepEqual(groupNexusDays([]), []);
});

test("the day label says today, yesterday or the weekday, otherwise the date", () => {
  const now = new Date(2026, 11, 27, 0, 5);
  assert.equal(nexusDayName(at(27, 0, 1), { now }), "Heute");
  assert.equal(nexusDayName(at(26, 23, 50), { now }), "Gestern");
  assert.equal(nexusDayName(at(25, 12), { now }), "Freitag");
  assert.equal(nexusDayName(at(21, 12), { now, short: true }), "Montag");
  // A week ago the weekday would be ambiguous.
  assert.match(nexusDayName(at(20, 12), { now }), /20\.12\.2026/);
  assert.equal(nexusDayName(at(20, 12), { now, short: true }), "20.12.26");
  // A clock that runs ahead must not turn into a weekday of the past.
  assert.equal(nexusDayName(at(29, 12), { now, short: true }), "29.12.26");
  assert.equal(nexusDayName("kaputt", { now, short: true }), "Datum unbekannt");
});

test("only messages that arrive while the chat is open count as fresh", () => {
  let state: NexusArrivals = { scope: "", known: null, fresh: new Set() };
  state = trackNexusArrivals(state, "room:1", null);
  state = trackNexusArrivals(state, "room:1", ["a", "b"]);
  assert.equal(state.fresh.size, 0);
  const same = trackNexusArrivals(state, "room:1", ["a", "b"]);
  assert.equal(same, state);
  state = trackNexusArrivals(state, "room:1", ["a", "b", "c"]);
  assert.deepEqual([...state.fresh], ["c"]);
  // Another chat starts without animating its history.
  state = trackNexusArrivals(state, "dm:2", ["x", "y"]);
  assert.equal(state.fresh.size, 0);
});

test("reactions are counted per emoji and mark the own one", () => {
  const reaction = (id: string, message_id: string, user_id: string, emoji: string) => ({
    id,
    message_id,
    user_id,
    emoji,
  });
  assert.deepEqual(
    groupNexusReactions(
      [
        reaction("1", "m", "lea", "👍"),
        reaction("2", "m", "me", "👍"),
        reaction("3", "m", "ben", "🔥"),
        reaction("4", "other", "me", "🔥"),
      ] as never,
      "m",
      "me",
    ),
    [
      { emoji: "👍", count: 2, mine: true },
      { emoji: "🔥", count: 1, mine: false },
    ],
  );
});

test("one to three emoji alone are shown large, words and digits never", () => {
  for (const text of ["🔥", "👍🏽", "❤️", "👨‍👩‍👧", "🎉🎉🎉", " 😂 "])
    assert.ok(isNexusEmojiOnly(text), text);
  for (const text of ["", "ok 🔥", "123", "🔥🔥🔥🔥", "#", "Moin"])
    assert.ok(!isNexusEmojiOnly(text), text);
});

test("the colour of a person is steady and inside the colour circle", () => {
  const ids = Array.from({ length: 200 }, (_, index) => `account-${index}`);
  for (const id of ids) {
    assert.equal(nexusHue(id), nexusHue(id));
    assert.ok(nexusHue(id) >= 0 && nexusHue(id) <= 360);
  }
  assert.ok(new Set(ids.map((id) => Math.round(nexusHue(id) / 30))).size >= 10);
});

test("a tap adds the own reaction once and takes only the own one back", () => {
  const others = [{ id: "1", message_id: "m", user_id: "mia", emoji: "👍" }];
  const added = toggleNexusReaction(others, "m", "me", "👍");
  assert.equal(added.length, 2);
  assert.deepEqual(toggleNexusReaction(added, "m", "me", "👍"), others);
  assert.equal(toggleNexusReaction(added, "m", "me", "❤️").length, 3);
});

test("pictures sent in a row form an album, words and quotes stand alone", () => {
  const picture = (id: string, minute: number, extra: Partial<LocalMessage> = {}) =>
    ({
      ...message(id, "lea", at(20, 10, minute)),
      content: "",
      attachment_url: `u/${id}.png`,
      attachment_type: "image/png",
      ...extra,
    }) as LocalMessage;
  const albums = (messages: LocalMessage[], apart?: string) =>
    groupNexusDays(messages).flatMap((day) =>
      groupNexusAlbums(day.bubbles, apart).map((group) =>
        group.map((bubble) => bubble.message.id).join(""),
      ),
    );
  const row = [picture("a", 0), picture("b", 1), picture("c", 2)];
  assert.deepEqual(albums(row), ["abc"]);
  assert.deepEqual(albums(row, "b"), ["a", "bc"]);
  assert.deepEqual(albums([...row, picture("d", 30)]), ["abc", "d"]);
  assert.deepEqual(albums([row[0], message("x", "lea", at(20, 10, 1)), row[2]]), ["a", "x", "c"]);
  for (const extra of [
    { content: "Schau mal" },
    { reply_to_id: "z" },
    { attachment_type: "application/pdf" },
    { attachment_url: null },
    { user_id: "ben" },
  ])
    assert.deepEqual(albums([row[0], picture("b", 1, extra)]), ["a", "b"]);
});
