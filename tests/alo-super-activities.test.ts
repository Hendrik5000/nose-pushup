import test from "node:test";
import assert from "node:assert/strict";
import { connectPlan, invitation } from "../src/lib/alo-connect";
import { studioPage } from "../src/lib/mira-site";
import { partyVote, partyScore, watchTime, watchPrefix } from "../src/lib/nexus-party";
import { streak, checkIn, duoEntry, replay } from "../src/lib/nexus-together";
import type { LocalMessage } from "../src/lib/local-chat";
import {
  addMiraMemoryNote,
  editMiraMemoryNote,
  setMiraMemoryEnabled,
  loadMiraMemoryNotes,
} from "../src/lib/mira-memory";

function message(user_id: string, day: number, content = checkIn("Training")): LocalMessage {
  return {
    user_id,
    created_at: new Date(2026, 1, day, 12).toISOString(),
    content,
    id: user_id + day,
    room_id: null,
    conversation_id: "dm",
    edited_at: null,
    reply_to_id: null,
  };
}
test("static studio export escapes copy and omits actions", () => {
  const html = studioPage({
    name: "</title><script>",
    description: "a & b",
    blocks: [
      { type: "paragraph", text: "<img>" },
      { type: "action", label: "secret", actionId: "hidden" },
    ],
  });
  assert.doesNotMatch(html, /<script>|<img>|secret|hidden/);
  assert.match(html, /a &amp; b/);
});
test("Connect resolves Saturday across years without adding a mandatory task", () => {
  const plan = connectPlan(
    "Organisiere für Samstag ein Schachturnier mit meinen Freunden. Der Verlierer macht zehn Liegestütze.",
    new Date(2026, 11, 30),
  )!;
  assert.match(plan.name, /Samstag 2\.1\.2027/);
  assert.match(plan.challenge, /Freiwillig.*zehn Liegestütze/);
  assert.match(invitation(plan.name, ["A", "B", "C", "D"], plan.challenge), /A gegen B\nC gegen D/);
  assert.equal(connectPlan("Schach")?.challenge, "");
  assert.equal(connectPlan("Theater"), null);
  assert.match(
    connectPlan("Schach morgen um 18:30 Uhr", new Date(2026, 11, 31))!.name,
    /Freitag 1\.1\.2027 · 18:30 Uhr/,
  );
  assert.doesNotMatch(
    connectPlan("Schach heute um 25 Uhr", new Date(2026, 11, 31))!.name,
    /25 Uhr/,
  );
  assert.equal(invitation("Schach", ["A", "B", "C"], ""), "");
  assert.equal(invitation("Schach", ["A", "B", " a ", "D"], ""), "");
  assert.match(
    invitation("Schach", ["A", "B", "C", "D"], "10 Kniebeugen"),
    /Freiwillig: 10 Kniebeugen/,
  );
});
test("party separates codes, rounds, edited answers and duplicate players", () => {
  const vote = partyVote("123456", 0, 0);
  assert.deepEqual(
    partyScore(
      [
        message("a", 1, vote),
        message("a", 2, partyVote("123456", 0, 1)),
        message("b", 1, partyVote("ABCDEF", 0, 0)),
        message("b", 1, partyVote("123456", 1, 1)),
        { ...message("c", 1, vote), edited_at: "x" },
      ],
      "123456",
      0,
    ),
    [1, 0],
  );
  const time = new Date().toISOString();
  assert.equal(watchTime(watchPrefix + time), Date.parse(time));
  assert.equal(watchTime(watchPrefix + "invalid"), null);
});
test("only both partners can extend a streak, yesterday counts until midnight", () => {
  const rows = [
    message("a", 1),
    message("b", 1),
    message("a", 2),
    message("b", 2),
    message("a", 3),
    message("c", 3),
  ];
  assert.equal(streak(rows, "a", "b", "Training", new Date(2026, 1, 3)), 2);
  assert.equal(streak(rows, "a", "b", "Training", new Date(2026, 1, 4)), 0);
  assert.equal(streak(rows, "a", "b", "Spielen", new Date(2026, 1, 3)), 0);
  assert.equal(replay(rows, 2026).days, 3);
  assert.equal(replay(rows, 2025).total, 0);
  assert.equal(duoEntry("Alo Duo · Countdown · 2026-02-29 · Test"), null);
  assert.equal(duoEntry("Alo Duo · Ziel · 2026-02-28 · Test")?.title, "Test");
});
test("memory edit respects consent, account, identity, conflicts and duplicates", () => {
  const data = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k),
        setItem: (k: string, v: string) => data.set(k, v),
      },
    },
  });
  try {
    const first = addMiraMemoryNote("alt", "a")!;
    addMiraMemoryNote("andere", "a");
    assert.equal(editMiraMemoryNote(first, "neu", "a"), null);
    setMiraMemoryEnabled(true, "a");
    setMiraMemoryEnabled(true, "b");
    assert.equal(editMiraMemoryNote(first, "neu", "b"), null);
    assert.equal(editMiraMemoryNote(first, " Andere ", "a"), null);
    assert.equal(editMiraMemoryNote(first, "neu", "a")?.id, first.id);
    assert.equal(editMiraMemoryNote(first, "stale", "a"), null);
    assert.equal(loadMiraMemoryNotes("a")[1].text, "neu");
  } finally {
    if (before) Object.defineProperty(globalThis, "window", before);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

import { partyInvite, recentCodes, chainMove, wordChain } from "../src/lib/nexus-party";
test("party reentry and alternating, unique word chain", () => {
  const code = "ABCDE1";
  const rows = [
    message("a", 1, partyInvite(code)),
    message("a", 2, chainMove(code, "Haus")),
    message("a", 3, chainMove(code, "Sofa")),
    message("b", 4, chainMove(code, "Schuh")),
    message("a", 5, chainMove(code, "Haus")),
  ];
  assert.deepEqual(recentCodes(rows), [code]);
  const chain = wordChain(rows, code);
  assert.deepEqual(chain.words, ["haus", "schuh"]);
  assert.equal(chain.allowed("a", "hund"), true);
  assert.equal(chain.allowed("b", "hund"), false);
});
