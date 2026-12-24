import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const provider = readFileSync("src/components/postfach/PostfachProvider.tsx", "utf8");
const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const write = provider.slice(
  provider.indexOf("const writeHistory"),
  provider.indexOf("const respondFriend"),
);

test("read and removal validate the current account and current item selection", () => {
  assert.ok(write.includes("const valid = navigationScope()"));
  assert.ok(write.includes("!valid() || isGuest"));
  assert.ok(write.includes("data.session?.user.id !== userId"));
  assert.ok(write.includes('kind === "read" || !isActionable(item)'));
  assert.ok(write.includes("itemsRef.current.some"));
  assert.ok(write.includes("if (!valid()) return;"));
  assert.ok(write.includes("if (valid()) await refresh()"));
});

test("writes do not hide messages optimistically and refresh cannot overlap them", () => {
  assert.doesNotMatch(write, /setItems\(/);
  assert.ok(write.includes("writeLock.current = token"));
  assert.ok(write.includes("writeLock.current === token"));
  assert.ok(provider.includes("inFlight.current || writeLock.current"));
  assert.ok(page.includes("!postfach.syncStatus?.failed &&"));
  assert.ok(page.includes("!postfach.mutationPending &&"));
});
