import { test } from "node:test";
import assert from "node:assert/strict";
import { applyNexusReactionIntent } from "../src/lib/nexus-reaction-intent";
import type { LocalReaction } from "../src/lib/local-chat";
const row = (user_id: string, emoji: string): LocalReaction => ({
  id: user_id + emoji,
  user_id,
  emoji,
  message_id: "m",
});

function setup() {
  let rows = [row("me", "👍"), row("other", "👍")];
  const operations: string[] = [];
  let live = true;
  return {
    operations,
    rows: () => rows,
    stop: () => {
      live = false;
    },
    ports: {
      read: async () => [...rows],
      toggle: async (emoji: string) => {
        operations.push(emoji);
        rows = rows.some((r) => r.user_id === "me" && r.emoji === emoji)
          ? rows.filter((r) => r.user_id !== "me" || r.emoji !== emoji)
          : [...rows, row("me", emoji)];
      },
      current: () => live,
    },
  };
}
test("switches the user's reaction without touching other users; tapping again removes it", async () => {
  const s = setup();
  const result = await applyNexusReactionIntent(s.ports, "m", "me", "❤️");
  assert.equal(result.complete, true);
  assert.deepEqual(s.operations, ["❤️", "👍"]);
  assert.deepEqual(result.reactions, [row("other", "👍"), row("me", "❤️")]);
  assert.equal((await applyNexusReactionIntent(s.ports, "m", "me", "❤️")).complete, true);
  assert.deepEqual(s.rows(), [row("other", "👍")]);
});
test("failed addition preserves prior choice and lost response is read back", async () => {
  const s = setup();
  const result = await applyNexusReactionIntent(
    {
      ...s.ports,
      toggle: async () => {
        throw Error("offline");
      },
    },
    "m",
    "me",
    "❤️",
  );
  assert.equal(result.complete, false);
  assert.deepEqual(result.reactions, [row("me", "👍"), row("other", "👍")]);
});
test("account or room change stops remaining mutations and hides old response", async () => {
  const s = setup();
  const result = await applyNexusReactionIntent(
    {
      ...s.ports,
      toggle: async (value) => {
        await s.ports.toggle(value);
        s.stop();
      },
    },
    "m",
    "me",
    "❤️",
  );
  assert.deepEqual(s.operations, ["❤️"]);
  assert.deepEqual(result, { reactions: null, complete: false });
});
