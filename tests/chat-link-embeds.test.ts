import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  extractTikTokLinks,
  onlyTikTokLinks,
  parseTikTokLink,
  tiktokEmbedSrc,
  tiktokOEmbedUrl,
  videoIdFromOEmbed,
} from "../src/lib/link-embeds";
import { resolveTikTokPostId } from "../src/lib/tiktok-preview.server";

const id = "7301234567890123456";
const direct = `https://www.tiktok.com/@fussball/video/${id}`;
const share = "https://vm.tiktok.com/ZMabcdef123/";

test("multiple URLs preserve order; exact IDs deduplicate across mobile and tracking links", () => {
  const links = extractTikTokLinks(
    `Schau mal: ${direct}?_t=tracking, ${share} und https://m.tiktok.com/v/${id}.html`,
  );
  assert.deepEqual(links, [
    { url: direct, videoId: id },
    { url: share, videoId: null },
  ]);
});

test("vm, vt, /t/, pro and lite share formats are recognized with tracking removed", () => {
  const links = extractTikTokLinks(
    "https://vm.tiktok.com/abc/ https://vt.tiktok.com/XYZ/ https://www.tiktok.com/t/abc/?foo=bar https://pro.tiktok.com/t/ProExample/ https://lite.tiktok.com/t/LiteExample/",
  );
  assert.equal(links.length, 5);
  assert.ok(links.every((link) => link.videoId === null));
  assert.equal(links[2].url, "https://www.tiktok.com/t/abc/");
});

test("video and photo post paths, not profiles or fake query IDs", () => {
  assert.equal(parseTikTokLink(`https://www.tiktok.com/@abc/photo/${id}`)?.videoId, id);
  assert.equal(parseTikTokLink(`https://www.tiktok.com/player/v1/${id}`)?.videoId, id);
  for (const url of [
    "https://www.tiktok.com/@creator",
    "https://www.tiktok.com/search?q=/video/7301234567890123456",
    "https://www.tiktok.com.evil.example/t/abc/",
    "https://www.tiktok.com@evil.example/t/abc/",
    "https://evil@www.tiktok.com/t/abc/",
    "https://www.tiktok.com:9000/t/abc/",
    "https://evil.example/https://www.tiktok.com/t/abc/",
    "https://example.com/tiktok",
  ])
    assert.equal(parseTikTokLink(url), null, url);
  assert.deepEqual(extractTikTokLinks("Kein Link oder https://example.com/tiktok"), []);
});

test("only link messages can omit the chat bubble without losing accompanying text", () => {
  assert.ok(onlyTikTokLinks(`${direct}.\n${share}`));
  assert.equal(onlyTikTokLinks(`Guck mal ${direct}`), false);
  assert.equal(onlyTikTokLinks(`${direct} https://example.com`), false);
  assert.equal(onlyTikTokLinks(""), false);
});

test("official embed has controls, description and no autoplay; invalid URLs are rejected", () => {
  const src = new URL(tiktokEmbedSrc(id));
  assert.equal(src.origin, "https://www.tiktok.com");
  assert.equal(src.pathname, `/player/v1/${id}`);
  assert.equal(src.searchParams.get("autoplay"), "0");
  assert.equal(src.searchParams.get("controls"), "1");
  assert.throws(() => tiktokEmbedSrc("123456?autoplay=1"));
  assert.equal(new URL(tiktokOEmbedUrl(share)).searchParams.get("url"), share);
});

test("oEmbed extracts only the numeric ID, never the supplied code or non-TikTok iframe", () => {
  assert.equal(videoIdFromOEmbed({ embed_product_id: id }), id);
  assert.equal(
    videoIdFromOEmbed({
      html: `<iframe src="https://www.tiktok.com/player/v1/${id}?a=1"></iframe>`,
    }),
    id,
  );
  assert.equal(
    videoIdFromOEmbed({ html: `<iframe src="https://evil.example/player/v1/${id}">` }),
    null,
  );
  assert.equal(videoIdFromOEmbed({ embed_product_id: "1?evil=true" }), null);
});

test("share links that lead to an address without a name still reach the video", async () => {
  const nameless = `https://www.tiktok.com/@/video/${id}`;
  assert.equal(parseTikTokLink(nameless + "?_r=1")?.videoId, id);
  const mock: typeof fetch = async () =>
    new Response(null, { status: 301, headers: { location: nameless + "?_r=1&_t=abc" } });
  assert.equal(await resolveTikTokPostId(share, mock), id);
});

test("manual short-link redirect stops at canonical ID without requesting video", async () => {
  const requested: string[] = [];
  const mock: typeof fetch = async (input, init) => {
    requested.push(String(input));
    assert.equal(init?.method, "HEAD");
    assert.equal(init?.redirect, "manual");
    assert.equal(init?.credentials, "omit");
    return new Response(null, { status: 302, headers: { location: direct } });
  };
  assert.equal(await resolveTikTokPostId(share, mock), id);
  assert.deepEqual(requested, [share]);
});

test("redirects outside TikTok are blocked before any destination request", async () => {
  const requested: string[] = [];
  const mock: typeof fetch = async (input) => {
    requested.push(String(input));
    return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/private" } });
  };
  assert.equal(await resolveTikTokPostId(share, mock), null);
  assert.deepEqual(requested, [share]);
  assert.equal(await resolveTikTokPostId("https://evil.example/t/abc/", mock), null);
  assert.deepEqual(requested, [share]);
});

test("fixed oEmbed fallback returns a verified ID and refuses oversized response", async () => {
  const mock: typeof fetch = async (input, init) => {
    if (init?.method === "HEAD") return new Response(null, { status: 405 });
    assert.equal(String(input), tiktokOEmbedUrl(share));
    assert.equal(init?.redirect, "error");
    return Response.json({ embed_product_id: id });
  };
  assert.equal(await resolveTikTokPostId(share, mock), id);
  const oversized: typeof fetch = async (_input, init) =>
    init?.method === "HEAD"
      ? new Response(null, { status: 405 })
      : Response.json({ embed_product_id: id, filler: "x".repeat(70000) });
  assert.equal(await resolveTikTokPostId(share, oversized), null);
});

test("embeds render outside the chat bubble, borderless, with a working fallback and user-initiated player load", () => {
  const row = readFileSync("src/components/chat/NexusMessageRow.tsx", "utf8");
  const component = readFileSync("src/components/chat/MessageLinkEmbeds.tsx", "utf8");
  const fn = readFileSync("src/lib/nexus-video-preview.functions.ts", "utf8");
  assert.match(
    row,
    /showBubble = !embedsOnly \|\| !!message.reply_to_id \|\| !!message.attachment_url/,
  );
  assert.match(row, /<\/div>\s*\)\}\s*<MessageLinkEmbeds\s+content=\{message.content\}/);
  assert.match(
    row,
    /\{!embedsOnly && message.content && <NexusText content=\{message.content\} \/>\}/,
  );
  const styles = readFileSync("src/components/chat/nexus-media.css", "utf8");
  assert.match(component, /data-shape="portrait"/);
  assert.match(styles, /\[data-shape="portrait"\] > & \{\s*aspect-ratio: 9 \/ 16;/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|autoplay=1|-top-/);
  const handshake = readFileSync("src/lib/tiktok-player-state.ts", "utf8");
  assert.match(handshake, /event.origin !== "https:\/\/www.tiktok.com"/);
  assert.match(handshake, /event.source !== frameWindow/);
  assert.match(component, /href=\{link.url\}/);
  assert.match(component, /readTikTokPlayerMessage\(event, frame.current\?\.contentWindow\)/);
  assert.match(component, /generation.current !== attempt/);
  assert.match(component, /TIKTOK_PLAYER_TIMEOUT_MS/);
  assert.match(component, /onPlay=\{\(\) => void load\(\)\}/);
  assert.doesNotMatch(component, /new IntersectionObserver/);
  assert.match(fn, /middleware\(\[requireSupabaseAuth\]\)/);
});

test("Pro and Lite shares resolve through the same safe public video-ID path", async () => {
  const pro = "https://pro.tiktok.com/t/ProExample/";
  const lite = "https://lite.tiktok.com/t/LiteExample/";
  const requested: string[] = [];
  const mock: typeof fetch = async (input, init) => {
    requested.push(String(input));
    assert.equal(init?.method, "HEAD");
    assert.equal(init?.credentials, "omit");
    return new Response(null, {
      status: 302,
      headers: { location: String(input) === pro ? lite : direct },
    });
  };
  assert.equal(await resolveTikTokPostId(pro, mock), id);
  assert.deepEqual(requested, [pro, lite]);
  assert.equal(await resolveTikTokPostId(lite, mock), id);
  assert.equal(parseTikTokLink("https://lite.tiktok.com.evil.example/t/Fake/"), null);
});

test("non-video invitations do not become embedded videos or trigger further requests", async () => {
  const lite = "https://lite.tiktok.com/t/ExampleInvite/";
  const requested: string[] = [];
  const mock: typeof fetch = async (input) => {
    requested.push(String(input));
    return new Response(null, {
      status: 302,
      headers: { location: "https://www.tiktok.com/d/1/ExampleInvite/" },
    });
  };
  assert.equal(await resolveTikTokPostId(lite, mock), null);
  assert.deepEqual(requested, [lite]);
});
