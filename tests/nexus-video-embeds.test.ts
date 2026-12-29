import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  externalVideoPlayer,
  extractNexusEmbeds,
  onlyNexusEmbedLinks,
  parseExternalVideo,
} from "../src/lib/nexus-video-embeds.ts";

const ytId = "Test_Video1";
const vmId = "123456789";
const youtube = "https://www.youtube.com/watch?v=" + ytId;
const shorts = "https://youtube.com/shorts/" + ytId;
const vimeo = "https://vimeo.com/" + vmId;
const tiktok = "https://lite.tiktok.com/t/Example/";

test("recognizes YouTube videos, short links, Shorts and the official embed URL", () => {
  for (const url of [
    youtube + "&si=tracking",
    "https://youtu.be/" + ytId + "?feature=share",
    "https://m.youtube.com/embed/" + ytId,
    "https://www.youtube-nocookie.com/embed/" + ytId,
    "https://youtube.com/live/" + ytId,
  ]) {
    assert.deepEqual(parseExternalVideo(url), {
      provider: "youtube",
      id: ytId,
      url: youtube,
      portrait: false,
    });
  }
  assert.equal(parseExternalVideo(shorts)?.portrait, true);
});

test("supports public Vimeo, but leaves private and unlisted URLs alone", () => {
  assert.deepEqual(parseExternalVideo(vimeo + "?share=copy"), {
    provider: "vimeo",
    id: vmId,
    url: vimeo,
    portrait: false,
  });
  assert.equal(parseExternalVideo(vimeo + "/privatehash"), null);
  assert.equal(parseExternalVideo("https://player.vimeo.com/video/" + vmId + "?h=secret"), null);
  assert.equal(parseExternalVideo("https://player.vimeo.com/video/" + vmId)?.id, vmId);
});

test("preserves order, deduplicates aliases and keeps mixed message text", () => {
  const content = `${tiktok} ${shorts} ${youtube} ${vimeo}.`;
  assert.deepEqual(
    extractNexusEmbeds(content).map((link) => link.provider),
    ["tiktok", "youtube", "vimeo"],
  );
  assert.equal(onlyNexusEmbedLinks(content), true);
  assert.equal(onlyNexusEmbedLinks("Schau mal: " + youtube), false);
  assert.equal(onlyNexusEmbedLinks(youtube + " https://example.com"), false);
});

test("rejects forged hosts, credentials, non-video IDs and arbitrary embeds", () => {
  for (const url of [
    "https://youtube.com.example.org/watch?v=" + ytId,
    "https://evil@youtube.com/watch?v=" + ytId,
    "https://youtube.com:8080/watch?v=" + ytId,
    "https://www.youtube.com/watch?v=wrong",
    "https://www.youtube.com/playlist?list=123",
    "https://vimeo.com/channels/123",
    "javascript:alert(1)",
    "https://example.com/embed/" + ytId,
  ]) {
    assert.equal(parseExternalVideo(url), null);
  }
});

test("player origins are fixed and playback never starts on its own", () => {
  const yt = new URL(externalVideoPlayer(parseExternalVideo(youtube)!));
  const vm = new URL(externalVideoPlayer(parseExternalVideo(vimeo)!));
  assert.equal(yt.origin, "https://www.youtube-nocookie.com");
  assert.equal(vm.origin, "https://player.vimeo.com");
  assert.equal(yt.searchParams.get("playsinline"), "1");
  assert.equal(vm.searchParams.get("dnt"), "1");
  assert.equal(yt.searchParams.get("autoplay"), "0");
  assert.equal(vm.searchParams.get("autoplay"), "0");
  const tapped = new URL(externalVideoPlayer(parseExternalVideo(youtube)!, true));
  assert.equal(tapped.searchParams.get("autoplay"), "1");
  assert.throws(() =>
    externalVideoPlayer({
      provider: "youtube",
      id: "../evil",
      url: "https://example.com",
      portrait: false,
    }),
  );
});

test("extra providers mount only after click; original links and message actions remain", () => {
  const component = readFileSync("src/components/chat/MessageLinkEmbeds.tsx", "utf8");
  const row = readFileSync("src/components/chat/NexusMessageRow.tsx", "utf8");
  assert.match(component, /useState\(false\)/);
  assert.match(component, /enabled && !failed \? \(/);
  assert.match(component, /-Player laden/);
  assert.match(component, /Player schließen/);
  assert.match(component, /strict-origin-when-cross-origin/);
  assert.match(component, /href=\{link.url\}/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
  assert.match(row, /onlyNexusEmbedLinks\(message.content\)/);
  assert.match(row, /!embedsOnly \|\| !!message.reply_to_id \|\| !!message.attachment_url/);
  assert.match(row, /aria-label="Weitere Nachrichtenaktionen"/);
});

test("recognizes time-specific YouTube links without leaking tracking parameters", () => {
  const link = parseExternalVideo(youtube + "&t=1m5s&si=tracking")!;
  assert.equal(link.startSeconds, 65);
  assert.equal(link.url, youtube + "&t=65");
  assert.equal(new URL(externalVideoPlayer(link)).searchParams.get("start"), "65");
  assert.equal(extractNexusEmbeds(youtube + " " + link.url).length, 2);
  assert.equal(parseExternalVideo(youtube + "&t=99999999")?.startSeconds, undefined);
});
