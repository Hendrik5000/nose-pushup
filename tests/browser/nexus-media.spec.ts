import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const tiktok = "7211250685902359850";
const shots = process.env.ALO_SHOTS;

/** A picture drawn here, so no test ever asks a foreign server for one. */
const drawn = (width: number, height: number, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#101828"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="50%" cy="45%" r="18%" fill="#fff" opacity=".35"/></svg>`;
const svg = { contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" } };

const player = `<body style="margin:0;background:#123;color:#fff;font:20px sans-serif"><p>Player</p><script>
  const say = (type) => parent.postMessage({ type, "x-tiktok-player": true }, "*");
  addEventListener("message", (event) => {
    if (event.data?.type === "play") document.querySelector("p").textContent = "läuft";
  });
  if (!SILENT) requestAnimationFrame(() => say("onPlayerReady"));
</script>`;

async function chatWith(page: Page, contents: string[], silent = false) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const room = String(tables.rooms.find((one) => String(one.name).startsWith("Frühsport"))!.id);
  const base = tables.messages.find((message) => message.room_id === room)!;
  tables.messages = [
    ...tables.messages.filter((message) => message.room_id !== room),
    ...contents.map((content, index) => ({
      ...base,
      id: `00000000-0000-4000-8098-0000000001${String(index).padStart(2, "0")}`,
      content,
      attachment_url: null,
      attachment_type: null,
      attachment_name: null,
      reply_to_id: null,
      created_at: new Date(Date.now() - (contents.length - index) * 60_000).toISOString(),
    })),
  ];
  const asked: string[] = [];
  await page.route(/tiktok\.com|youtube-nocookie\.com|imgur\.com|example\.org/, (route) => {
    const url = new URL(route.request().url());
    asked.push(url.hostname + url.pathname);
    if (/tiktok|youtube/.test(url.hostname))
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: player.replace("SILENT", String(silent)),
      });
    return route.fulfill({ ...svg, body: drawn(900, 600, "#e07a5f") });
  });
  await page.route("**/_serverFn/**", (route) => {
    const body = route.request().postData() ?? "";
    if (!/tiktok|youtube|youtu\.be/.test(body)) return route.fallback();
    const tall = body.includes("tiktok");
    const poster = `data:image/svg+xml;base64,${Buffer.from(
      drawn(tall ? 540 : 960, tall ? 960 : 540, tall ? "#3d5a80" : "#81b29a"),
    ).toString("base64")}`;
    return route.fulfill({
      json: {
        result: {
          videoId: tall ? tiktok : "dQw4w9WgXcQ",
          title: "Zehn Liegestütze vor dem Frühstück, und dann ein sehr langer Titel dahinter",
          author: "Mia trainiert",
          poster,
        },
        context: {},
      },
    });
  });
  await open(page, "/chat");
  await page
    .getByRole("complementary", { name: "Chats und Räume" })
    .getByRole("button", { name: /Frühsport/ })
    .click();
  await expect(page.locator(".nx-row").first()).toBeVisible();
  return asked;
}

const fits = (page: Page) =>
  page.evaluate(() => {
    const pane = document.querySelector(".nx-thread")!;
    return pane.scrollWidth - pane.clientWidth;
  });

for (const width of [320, 390, 1280])
  test(`a TikTok shows its cover and plays in place at ${width} px`, async ({ member: page }) => {
    await page.setViewportSize({ width, height: 844 });
    const asked = await chatWith(page, [`Schau mal https://vm.tiktok.com/ZMabc123/ mega`]);
    const card = page.locator(".nx-video");
    await expect(card.getByText("Mia trainiert")).toBeVisible();
    // The provider itself is only contacted after a tap.
    expect(asked).toEqual([]);
    const before = (await card.locator(".nx-video-stage").boundingBox())!;
    expect(before.height / before.width).toBeCloseTo(16 / 9, 1);
    if (shots) await page.screenshot({ path: `${shots}tiktok-${width}.png` });
    await card.getByRole("button", { name: "TikTok-Video laden" }).click();
    await expect(
      page.frameLocator('iframe[title="TikTok-Video"]').getByText("läuft"),
    ).toBeVisible();
    expect(asked[0]).toBe(`www.tiktok.com/player/v1/${tiktok}`);
    await expect(card.locator(".nx-video-cover")).toHaveCount(0);
    expect(await card.locator(".nx-video-stage").boundingBox()).toEqual(before);
    expect(await fits(page)).toBeLessThanOrEqual(0);
    await card.getByRole("button", { name: "Player schließen" }).click();
    await expect(card.getByRole("button", { name: "TikTok-Video laden" })).toBeVisible();
  });

test("a TikTok player that never reports back is shown anyway", async ({ member: page }) => {
  await chatWith(page, [`https://www.tiktok.com/@alo/video/${tiktok}`], true);
  const card = page.locator(".nx-video");
  await card.getByRole("button", { name: "TikTok-Video laden" }).click();
  await expect(card.getByRole("status")).toHaveText("Video wird geladen …");
  await expect(card.getByRole("link", { name: /Startet nicht/ })).toBeVisible();
  await expect(page.frameLocator('iframe[title="TikTok-Video"]').getByText("Player")).toBeVisible();
});

test("YouTube keeps its wide shape and starts with one tap", async ({ member: page }) => {
  const asked = await chatWith(page, ["https://youtu.be/dQw4w9WgXcQ"]);
  await expect(page.getByText("Mia trainiert")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}youtube.png` });
  await page.getByRole("button", { name: "YouTube-Player laden" }).click();
  await expect(page.locator('iframe[title="YouTube-Video"]')).toHaveAttribute("src", /autoplay=1/);
  await expect.poll(() => asked.length).toBe(1);
});

test("picture links show the picture, unknown hosts only after a tap", async ({ member: page }) => {
  const asked = await chatWith(page, [
    "https://bilder.example.org/urlaub.jpg",
    "https://i.imgur.com/abcdefg.jpg",
  ]);
  const picture = page.getByRole("img", { name: "Bild von i.imgur.com" });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((one: HTMLImageElement) => one.naturalWidth)).toBe(900);
  expect(asked).toEqual(["i.imgur.com/abcdefg.jpg"]);
  if (shots) await page.screenshot({ path: `${shots}pictures.png` });
  await page.getByRole("button", { name: /Bild anzeigen.*bilder\.example\.org/ }).click();
  await expect(page.getByRole("img", { name: "Bild von bilder.example.org" })).toBeVisible();
  expect(asked).toContain("bilder.example.org/urlaub.jpg");

  const thumb = page.getByRole("button", { name: "Bild von i.imgur.com vergrößern" });
  await thumb.click();
  const large = page.getByRole("dialog", { name: "Bild von i.imgur.com" });
  await expect(large).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}lightbox.png` });
  const width = () => large.getByRole("img").evaluate((one) => one.getBoundingClientRect().width);
  const small = await width();
  await large.getByRole("button", { name: "Bild vergrößern" }).click();
  await expect.poll(width).toBeGreaterThan(small * 1.5);
  await page.keyboard.press("Escape");
  await expect(large).toHaveCount(0);
  await expect(thumb).toBeFocused();
});

test("sent pictures keep their own shape without bars", async ({ member: page }) => {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const room = String(tables.rooms.find((one) => String(one.name).startsWith("Frühsport"))!.id);
  const messages = tables.messages.filter((message) => message.room_id === room).slice(-3);
  const shapes = [
    [600, 900],
    [1200, 700],
    [900, 900],
  ];
  messages.forEach((message, index) =>
    Object.assign(message, {
      content: index === 1 ? "Unser Platz heute früh, schon richtig hell" : "",
      attachment_url: `${message.user_id}/room-${room}/00000000-0000-4000-8098-00000000020${index}.png`,
      attachment_type: "image/png",
      attachment_name: `bild-${index}.png`,
    }),
  );
  await page.route("**/storage/v1/object/sign/**/*.png?*", (route) => {
    const index = Number(/20(\d)\.png/.exec(route.request().url())?.[1] ?? 0);
    const [width, height] = shapes[index];
    return route.fulfill({ ...svg, body: drawn(width, height, "#f2cc8f") });
  });
  await open(page, "/chat");
  await page
    .getByRole("complementary", { name: "Chats und Räume" })
    .getByRole("button", { name: /Frühsport/ })
    .click();
  const pictures = page.locator(".nx-image[data-state='ready']");
  await expect(pictures).toHaveCount(3);
  if (shots) await page.screenshot({ path: `${shots}sent.png` });
  for (const [index, [width, height]] of shapes.entries()) {
    const box = (await pictures.nth(index).boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(width / height, 1);
  }
  expect(await fits(page)).toBeLessThanOrEqual(0);
});

test("pictures sent in a row lie side by side and still open one by one", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const room = String(tables.rooms.find((one) => String(one.name).startsWith("Frühsport"))!.id);
  const row = tables.messages.filter((message) => message.room_id === room).slice(-4);
  row.forEach((message, index) =>
    Object.assign(message, {
      user_id: row[0].user_id,
      reply_to_id: null,
      content: index < 3 ? "" : "Das war es",
      created_at: new Date(Date.now() - (4 - index) * 60_000).toISOString(),
      attachment_url:
        index < 3
          ? `${row[0].user_id}/room-${room}/00000000-0000-4000-8098-00000000020${index}.png`
          : null,
      attachment_type: index < 3 ? "image/png" : null,
      attachment_name: index < 3 ? `bild-${index}.png` : null,
    }),
  );
  await page.route("**/storage/v1/object/sign/**/*.png?*", (route) =>
    route.fulfill({ ...svg, body: drawn(900, 700, "#81b29a") }),
  );
  await open(page, "/chat");
  await page
    .getByRole("complementary", { name: "Chats und Räume" })
    .getByRole("button", { name: /Frühsport/ })
    .click();
  const album = page.getByRole("group", { name: "3 Bilder" });
  const pictures = album.locator(".nx-image[data-state='ready']");
  await expect(pictures).toHaveCount(3);
  if (shots) await page.screenshot({ path: `${shots}album.png` });
  const [wide, left, right] = await Promise.all(
    [0, 1, 2].map(async (index) => (await pictures.nth(index).boundingBox())!),
  );
  expect(left.y).toBeCloseTo(right.y, 0);
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(wide.width).toBeGreaterThan(left.width * 1.9);
  await pictures.nth(1).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pictures.nth(1)).toBeFocused();
  expect(await fits(page)).toBeLessThanOrEqual(0);
});
