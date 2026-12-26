import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync("src/components/admin/LeitstelleChatPanel.tsx", "utf8");
const track = source.match(/function trackChatScroll\(\) \{([\s\S]*?)\n {2}\}/)?.[1];
const jump = source.match(/function jumpToLatest\(\) \{([\s\S]*?)\n {2}\}/)?.[1];
assert.ok(track && jump);

const harness = () => {
  const node = { scrollHeight: 1000, scrollTop: 200, clientHeight: 400 };
  const state = { show: false };
  const ctx = {
    viewport: { current: node },
    connected: true,
    searching: { current: false },
    allowScroll: { current: true },
    setShowLatest: (value: boolean) => (state.show = value),
  };
  return {
    node,
    state,
    ctx,
    track: () => vm.runInNewContext(`(() => {${track}})()`, ctx),
    jump: () => vm.runInNewContext(`(() => {${jump}})()`, ctx),
  };
};

test("reading older history turns off automatic scrolling and reveals an explicit return", () => {
  const h = harness();
  h.track();
  assert.equal(h.node.scrollTop, 200);
  assert.equal(h.ctx.allowScroll.current, false);
  assert.equal(h.state.show, true);
  h.jump();
  assert.equal(h.node.scrollTop, 1000);
  assert.equal(h.ctx.allowScroll.current, true);
  assert.equal(h.state.show, false);
});

test("near-bottom reading stays automatic except during active search", () => {
  const h = harness();
  h.node.scrollTop = 570;
  h.track();
  assert.equal(h.state.show, false);
  assert.equal(h.ctx.allowScroll.current, true);
  h.ctx.searching.current = true;
  h.track();
  assert.equal(h.ctx.allowScroll.current, false);
  h.jump();
  assert.equal(h.node.scrollTop, 570);
});

test("disconnected or search mode cannot jump; button is scoped to loaded active chat", () => {
  const h = harness();
  h.ctx.connected = false;
  h.jump();
  assert.equal(h.node.scrollTop, 200);
  assert.match(source, /connected && showLatest && messages.length > 0 && !searchOpen/);
  assert.match(source, /onScroll=\{trackChatScroll\}/);
  assert.match(source, /onClick=\{jumpToLatest\}/);
  assert.match(source, /setShowLatest\(false\);\s*setReferenceStatus\(""\);\s*setMessages\(\[\]\)/);
});
