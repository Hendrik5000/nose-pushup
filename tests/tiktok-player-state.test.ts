import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isTikTokPostId,
  readTikTokPlayerMessage,
  TIKTOK_PLAYER_TIMEOUT_MS,
} from "../src/lib/tiktok-player-state.ts";

const frame = {} as Window;
const message = (type: string, extra = {}) => ({
  origin: "https://www.tiktok.com",
  source: frame,
  data: { "x-tiktok-player": true, type },
  ...extra,
});

test("only the correct TikTok iframe can reveal a ready player", () => {
  assert.equal(readTikTokPlayerMessage(message("onPlayerReady"), frame), "ready");
  assert.equal(
    readTikTokPlayerMessage(message("onPlayerReady", { origin: "https://evil.test" }), frame),
    null,
  );
  assert.equal(readTikTokPlayerMessage(message("onPlayerReady", { source: {} }), frame), null);
  assert.equal(readTikTokPlayerMessage(message("onPlayerReady"), null), null);
  assert.equal(
    readTikTokPlayerMessage(message("onPlayerReady", { data: { type: "onPlayerReady" } }), frame),
    null,
  );
  assert.equal(readTikTokPlayerMessage(message("onStateChange"), frame), null);
});

test("both official player failures collapse to a retry card", () => {
  assert.equal(readTikTokPlayerMessage(message("onPlayerError"), frame), "error");
  assert.equal(readTikTokPlayerMessage(message("onError"), frame), "error");
  assert.equal(readTikTokPlayerMessage(message("onPlayerError", { data: null }), frame), null);
});

test("invalid resolver output never becomes an iframe URL", () => {
  assert.equal(isTikTokPostId("7301234567890123456"), true);
  for (const value of [null, 730123456, "abc", "123456?autoplay=1", "12345"])
    assert.equal(isTikTokPostId(value), false);
});

test("player waits behind its cover until ready; timeout, retry and close are bounded", () => {
  const source = readFileSync("src/components/chat/MessageLinkEmbeds.tsx", "utf8").split(
    "function ExternalVideoEmbed",
  )[0];
  assert.equal(TIKTOK_PLAYER_TIMEOUT_MS, 9_000);
  assert.match(source, /phase === "loading" \|\| shown/);
  // A player without size is slowed down by the browser and never gets ready.
  assert.doesNotMatch(source, /\bh-0\b|"invisible|display: "none"/);
  assert.match(source, /aria-hidden=\{!shown\}/);
  assert.match(source, /tabIndex=\{shown \? 0 : -1\}/);
  assert.match(source, /generation.current !== current/);
  assert.match(source, /window.clearTimeout\(timeout\)/);
  assert.match(source, /generation.current\+\+;\s*transition\("idle"\)/);
  assert.match(source, /Hier nicht abspielbar/);
  assert.match(source, /Auf TikTok öffnen/);
  assert.doesNotMatch(source, /loading="lazy"|new IntersectionObserver/);
});
