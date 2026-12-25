import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nexusNearLatest, scrollNexusLatest, scrollNexusMessage } from "../src/lib/nexus-scroll.ts";

test("recognizes bottom, near bottom and reading older messages", () => {
  assert.equal(nexusNearLatest({ scrollHeight: 2080, clientHeight: 480, scrollTop: 1600 }), true);
  assert.equal(nexusNearLatest({ scrollHeight: 2080, clientHeight: 480, scrollTop: 1550 }), true);
  assert.equal(nexusNearLatest({ scrollHeight: 2080, clientHeight: 480, scrollTop: 400 }), false);
  assert.equal(nexusNearLatest({ scrollHeight: 200, clientHeight: 480, scrollTop: 0 }), true);
});

test("jumping to latest changes only the supplied pane", () => {
  const pane = { scrollTop: 0, scrollHeight: 2080, clientHeight: 480 };
  scrollNexusLatest(pane as unknown as HTMLElement);
  assert.equal(pane.scrollTop, 1600);
});

test("search and reply scrolling stays in the pane and cannot target another conversation", () => {
  const calls: ScrollToOptions[] = [];
  const message = { getBoundingClientRect: () => ({ top: 350, height: 100 }) };
  const pane = {
    contains: (element: unknown) => element === message,
    scrollTop: 800,
    clientHeight: 500,
    getBoundingClientRect: () => ({ top: 100 }),
    scrollTo: (options: ScrollToOptions) => calls.push(options),
  };
  assert.equal(
    scrollNexusMessage(pane as unknown as HTMLElement, message as unknown as HTMLElement),
    true,
  );
  assert.deepEqual(calls, [{ top: 850, behavior: "instant" }]);
  assert.equal(
    scrollNexusMessage(pane as unknown as HTMLElement, {} as unknown as HTMLElement),
    false,
  );
  assert.equal(calls.length, 1);
});

test("the component follows new messages only while at the bottom and offers a deliberate jump", () => {
  const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
  const style = readFileSync("src/alo-mobile-shell.css", "utf8");
  assert.doesNotMatch(shell, /bottomRef.current\?\.scrollIntoView/);
  assert.match(shell, /ref=\{messageListRef\}/);
  assert.match(shell, /followsLatest.current = near/);
  assert.match(shell, /pane && followsLatest.current\) scrollNexusLatest/);
  assert.match(shell, /new ResizeObserver/);
  assert.match(shell, /Neueste Nachrichten/);
  assert.match(shell, /JSON.stringify\(\[userId, active.kind, active.id\]\)/);
  assert.match(style, /\.sport-chat-message-list \{[\s\S]*?touch-action: pan-y/);
});
