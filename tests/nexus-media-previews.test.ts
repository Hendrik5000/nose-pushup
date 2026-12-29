import assert from "node:assert/strict";
import test from "node:test";
import { parseImageLink } from "../src/lib/nexus-image-links";
import { extractNexusEmbeds, onlyNexusEmbedLinks } from "../src/lib/nexus-video-embeds";
import { readNexusVideoPreview } from "../src/lib/nexus-video-preview.server";

const id = "7301234567890123456";
const video = `https://www.tiktok.com/@demo/video/${id}`;
const cover = "https://p16-sign-va.tiktokcdn-eu.com/cover.jpeg?x=1";
const meta = {
  title: " Ein   Tanz ",
  author_name: "Demo",
  thumbnail_url: cover,
  embed_product_id: id,
};
const picture = () =>
  new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });

test("picture links show on their own only from large public hosts", () => {
  assert.equal(parseImageLink("https://i.imgur.com/abc.jpg")?.known, true);
  assert.equal(
    parseImageLink("https://pbs.twimg.com/media/Abc_1?format=jpg&name=large")?.known,
    true,
  );
  assert.equal(
    parseImageLink("https://giphy.com/gifs/katze-lustig-3oEjI6SIIHBdRxXI40")?.src,
    "https://i.giphy.com/media/3oEjI6SIIHBdRxXI40/giphy.webp",
  );
  const other = parseImageLink("https://www.example.org/a/Bild.PNG?w=2#x")!;
  assert.equal(other.known, false);
  assert.equal(other.host, "example.org");
  assert.equal(other.src, "https://www.example.org/a/Bild.PNG?w=2");
});

test("addresses that are no public picture stay ordinary links", () => {
  for (const url of [
    "http://i.imgur.com/abc.jpg",
    "https://me@i.imgur.com/abc.jpg",
    "https://i.imgur.com:8443/abc.jpg",
    "https://192.168.0.1/abc.jpg",
    "https://router/abc.jpg",
    "https://drucker.local/abc.jpg",
    "https://example.org/abc.svg",
    "https://example.org/abc.jpg.html",
    "https://pbs.twimg.com/media/Abc",
  ])
    assert.equal(parseImageLink(url), null, url);
});

test("a message that is only a picture link needs no bubble, text around it stays", () => {
  assert.equal(onlyNexusEmbedLinks("https://i.imgur.com/abc.jpg"), true);
  assert.equal(onlyNexusEmbedLinks("Schau: https://i.imgur.com/abc.jpg"), false);
  assert.equal(extractNexusEmbeds("https://i.imgur.com/a.jpg https://i.imgur.com/a.jpg").length, 1);
});

test("a TikTok preview carries title, name and the cover as data", async () => {
  const asked: string[] = [];
  const preview = await readNexusVideoPreview(video, async (input) => {
    asked.push(String(input));
    return String(input).includes("oembed") ? Response.json(meta) : picture();
  });
  assert.deepEqual(preview, {
    videoId: id,
    title: "Ein Tanz",
    author: "Demo",
    poster: "data:image/jpeg;base64,AQID",
  });
  assert.equal(asked.length, 2);
  assert.equal(asked[1], cover);
});

test("covers from other hosts, other types or beyond the limit are left out", async () => {
  const withCover = (thumbnail_url: string, answer: () => Response) => {
    const asked: string[] = [];
    return readNexusVideoPreview(video, async (input) => {
      asked.push(String(input));
      return String(input).includes("oembed")
        ? Response.json({ ...meta, thumbnail_url })
        : answer();
    }).then((preview) => ({ preview, asked }));
  };
  for (const host of [
    "https://evil.example/a.jpg",
    "http://127.0.0.1/a",
    "https://tiktokcdn.com.evil.example/a",
  ]) {
    const { preview, asked } = await withCover(host, picture);
    assert.equal(preview?.poster, null, host);
    assert.equal(asked.length, 1, host);
  }
  const page = () => new Response("<p>", { headers: { "content-type": "text/html" } });
  assert.equal((await withCover(cover, page)).preview?.poster, null);
  const huge = () =>
    new Response(new Uint8Array(700_000), { headers: { "content-type": "image/jpeg" } });
  assert.equal((await withCover(cover, huge)).preview?.poster, null);
});

test("without metadata the video itself still plays", async () => {
  const preview = await readNexusVideoPreview(
    video,
    async () => new Response(null, { status: 404 }),
  );
  assert.equal(preview?.videoId, id);
  assert.equal(preview?.poster, null);
});

test("YouTube and Vimeo ask only their own fixed addresses", async () => {
  for (const [url, start] of [
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/oembed?format=json&url="],
    ["https://vimeo.com/123456789", "https://vimeo.com/api/oembed.json?url="],
  ]) {
    const asked: string[] = [];
    const preview = await readNexusVideoPreview(url, async (input) => {
      asked.push(String(input));
      return asked.length === 1
        ? Response.json({ title: "T", thumbnail_url: "https://i.ytimg.com/vi/x/hqdefault.jpg" })
        : picture();
    });
    assert.ok(asked[0].startsWith(start));
    assert.ok(preview?.poster);
  }
  assert.equal(
    await readNexusVideoPreview("https://example.org/watch?v=1", async () => picture()),
    null,
  );
});
