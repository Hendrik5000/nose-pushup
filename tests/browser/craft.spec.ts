import type { Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { fromJSON, type SerovalJSON } from "seroval";
import { open, problems } from "./checks";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const running = (page: Page, prefix: string) =>
  page.evaluate(
    (start) =>
      document
        .getAnimations()
        .filter(
          (one) =>
            one.playState === "running" && (one as CSSAnimation).animationName?.startsWith(start),
        ).length,
    prefix,
  );
const user = "00000000-0000-4000-8000-000000000001";

/** A small picture with a soft run of colour. */
function png(width = 200, height = 130) {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const sum = ~body.reduce((crc, byte) => table[(crc ^ byte) & 255] ^ (crc >>> 8), ~0) >>> 0;
    const ends = Buffer.alloc(8);
    ends.writeUInt32BE(data.length);
    ends.writeUInt32BE(sum, 4);
    return Buffer.concat([ends.subarray(0, 4), body, ends.subarray(4)]);
  };
  const head = Buffer.from([0, 0, 0, width, 0, 0, 0, height, 8, 2, 0, 0, 0]);
  const rows = Array.from({ length: height }, (_, y) =>
    Buffer.from([0, ...Array.from({ length: width }, (_, x) => [60 + x, 90 + y, 150]).flat()]),
  );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test.describe("with movement", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const [width, colorScheme] of [
    [320, "dark"],
    [390, "light"],
    [1280, "dark"],
  ] as const)
    test(`light runs around the field only while Mira works (${width}, ${colorScheme})`, async ({
      member: page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 800 });
      let finish = () => {};
      const waits = new Promise<void>((done) => (finish = done));
      await fillMira(page, async () => {
        await waits;
        return "Fertig.";
      });
      await open(page, "/ai");
      await connectMira(page);
      await page.getByRole("textbox", { name: "Deine Frage an Mira" }).fill("Erzähl mir etwas");
      await page.getByRole("button", { name: "Nachricht senden" }).click();
      const field = page.locator("form[data-working]");
      await expect(field.locator(".alo-beam")).toBeVisible();
      const [around, light] = [
        (await field.boundingBox())!,
        (await field.locator(".alo-beam").boundingBox())!,
      ];
      expect(Math.abs(light.width - around.width)).toBeLessThan(6);
      expect(Math.abs(light.y - around.y)).toBeLessThan(4);
      await expect(page.locator('.alo-orbs[data-doing="think"]')).toBeVisible();
      await expect(page.getByText("Mira denkt nach")).toBeVisible();
      expect(await running(page, "alo-beam")).toBe(4);
      expect(await running(page, "alo-orb")).toBeGreaterThan(8);
      await shot(page, `beam-${width}`);
      finish();
      await expect(page.locator(".alo-beam, .alo-orbs")).toHaveCount(0);
      expect(await running(page, "alo-beam")).toBe(0);
    });

  test("the plus grows into the menu and one mark glides along", async ({ member: page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "/ai");
    await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
    const menu = page.locator(".mira-attachment-menu");
    await page.waitForTimeout(90);
    await shot(page, "menu-growing");
    const mark = menu.locator(".alo-glide");
    const files = menu.getByRole("button", { name: "Dateien vom Gerät" });
    await files.hover();
    const same = async (entry: typeof files) => {
      const [a, b] = [(await entry.boundingBox())!, (await mark.boundingBox())!];
      return Math.abs(a.y - b.y) + Math.abs(a.height - b.height) + Math.abs(a.x - b.x);
    };
    await expect.poll(() => same(files)).toBeLessThan(2);
    await shot(page, "menu");
    const vision = menu.getByRole("button", { name: "Mira Vision" });
    await vision.focus();
    await expect.poll(() => same(vision)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  });

  test("the metal rim leans to the finger and comes back", async ({ member: page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "/ai");
    const button = page.locator(".mira-voice-start");
    const box = (await button.boundingBox())!;
    await shot(page, "metal-rest");
    await page.mouse.move(box.x + 38, box.y + 22);
    await expect
      .poll(() => button.evaluate((one) => one.style.getPropertyValue("--metal-x")))
      .toMatch(/^0\.[2-4]/);
    await page.waitForTimeout(350);
    await shot(page, "metal");
    await page.mouse.move(10, 10);
    expect(await button.evaluate((one) => one.style.getPropertyValue("--metal-x"))).toBe("");
  });

  test("the lower edge glows with the real voice and rests in silence", async ({
    member: page,
  }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const context = new AudioContext();
        const tone = context.createOscillator();
        const volume = context.createGain();
        const out = context.createMediaStreamDestination();
        tone.connect(volume).connect(out);
        tone.start();
        void context.resume();
        Object.assign(window, { volume: (value: number) => (volume.gain.value = value) });
        return out.stream;
      };
    });
    await open(page, "/health");
    await page.evaluate(
      (userId) =>
        window.dispatchEvent(
          new CustomEvent("alo-open-workspace", {
            cancelable: true,
            detail: { userId, tab: "capture" },
          }),
        ),
      user,
    );
    await page
      .getByRole("button", { name: /Audio|Sprach|Aufnahme/ })
      .first()
      .click();
    const level = () =>
      page
        .locator("div:has(> .alo-voice-glow)")
        .evaluate((one) => Number(one.style.getPropertyValue("--level")));
    await expect.poll(level).toBeGreaterThan(0.6);
    await page.waitForTimeout(300);
    await shot(page, "glow");
    await page.evaluate(() => (window as unknown as { volume(value: number): void }).volume(0));
    await expect.poll(level).toBeLessThan(0.05);
    await page
      .getByRole("button", { name: /beenden|stoppen|Stopp/i })
      .first()
      .click();
    await expect(page.locator(".alo-voice-glow")).toHaveCount(0);
  });

  test("a saved suggestion is crossed by one wave and then lies still", async ({
    member: page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "deviceMemory", { value: 8 });
      Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
    });
    await open(page, "/ai");
    await page
      .getByRole("textbox", { name: "Deine Frage an Mira" })
      .fill("500 ml getrunken, 7 Stunden geschlafen und weck mich um 6:30");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    const card = page.locator(".mira-card");
    await card.locator(".mira-card-save").click();
    await expect(page.locator(".alo-wave")).toHaveCount(1);
    await page.waitForTimeout(250);
    await shot(page, "wave");
    await expect(page.locator(".alo-wave")).toHaveCount(0);
    await expect.poll(() => card.evaluate((one) => one.style.filter)).toBe("");
    await expect(card.getByRole("status")).toContainText("Gespeichert");
  });
});

for (const width of [320, 390, 1280])
  test(`pictures stand as strips, and the one pointed at opens (${width})`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("https://im.runware.ai/**", (route) => {
      const hue = Number(/\d+/.exec(route.request().url().split("/").pop()!)![0]) * 50;
      return route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 80% 65%)"/><stop offset="1" stop-color="hsl(${hue + 60} 70% 30%)"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/><circle cx="300" cy="180" r="80" fill="#fff8"/></svg>`,
      });
    });
    await page.addInitScript((owner) => {
      const at = new Date().toISOString();
      const messages = Array.from({ length: 8 }, (_, n) => [
        { role: "user", content: `Motiv ${n + 1}` },
        {
          role: "assistant",
          content: "Hier ist es.",
          media: {
            id: `m${n}`,
            capability: "image-generation",
            model: "test",
            kind: "image",
            url: `https://im.runware.ai/image/${n}.svg`,
          },
        },
      ]).flat();
      localStorage.setItem(
        `alo-workspace:v2:unconfigured:${owner}`,
        JSON.stringify([
          {
            id: "mira:pictures",
            kind: "mira",
            body: { id: "pictures", title: "Bilder", updatedAt: at, messages },
            updatedAt: at,
            revision: 0,
            dirty: true,
            deleted: false,
          },
        ]),
      );
    }, user);
    await open(page, "/ai");
    await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
    // A mouse that only lies there must not choose a strip that moves under it.
    await page.mouse.move(480, 364);
    await page.getByRole("button", { name: "Deine Bilder" }).press("Enter");
    const gallery = page.getByRole("dialog", { name: "Deine Bilder" });
    const strips = gallery.getByRole("list", { name: "Neueste Bilder" }).getByRole("listitem");
    await expect(strips).toHaveCount(width < 480 ? 4 : 6);
    const wide = (index: number) => strips.nth(index).evaluate((one) => one.clientWidth);
    expect(await wide(1)).toBeGreaterThanOrEqual(44);
    await strips.nth(2).getByRole("button").tap();
    await expect(strips.nth(2)).toHaveAttribute("data-open", "true");
    await page.waitForTimeout(300);
    await expect(strips.nth(2)).toHaveAttribute("data-open", "true");
    await expect(gallery.locator("figure")).toHaveCount(0);
    expect(await wide(2)).toBeGreaterThan((await wide(0)) * 1.9);
    await shot(page, `strips-${width}`);
    expect(await problems(page)).toEqual([]);
    await strips.nth(2).getByRole("button").tap();
    await expect(gallery.locator("figcaption")).toHaveText("Motiv 6");
    await gallery.getByRole("button", { name: "Alle Bilder" }).click();
    // By keyboard a strip opens while it is reached, and Enter shows the picture.
    await strips.nth(1).getByRole("button").focus();
    await expect(strips.nth(1)).toHaveAttribute("data-open", "true");
    await page.keyboard.press("Enter");
    await expect(gallery.locator("figcaption")).toHaveText("Motiv 7");
  });

for (const [width, colorScheme] of [
  [320, "light"],
  [1280, "dark"],
] as const)
  test(`light and colour are compared with the picture as it was (${width})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/tools?studio=image");
    await page
      .locator("main input[type=file]")
      .setInputFiles({ name: "bild.png", mimeType: "image/png", buffer: png() });
    await expect(page.locator(".studio-picture")).toBeVisible();
    await expect(page.locator(".alo-compare")).toHaveCount(0);
    await page.getByRole("slider", { name: "Helligkeit" }).fill("30");
    await page.getByRole("slider", { name: "Farbe" }).fill("40");
    const compare = page.getByRole("slider", { name: "Vorher und nachher vergleichen" });
    await expect(compare).toBeVisible();
    const line = () => page.locator(".alo-compare path").getAttribute("d");
    const before = await line();
    await compare.focus();
    await page.keyboard.press("PageUp");
    await page.keyboard.press("PageUp");
    await page.waitForTimeout(60);
    await shot(page, `compare-${width}`);
    // At rest the line is straight again, at its new place.
    await expect
      .poll(
        async () =>
          new Set([...(await line())!.matchAll(/([\d.]+) [\d.]+/g)].map((m) => m[1])).size,
      )
      .toBe(1);
    expect(await line()).not.toBe(before);
    expect(await problems(page)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Bild herunterladen" }).click();
    expect((await saved).suggestedFilename()).toBe("Alo-Bild.png");
    await page.getByRole("button", { name: "Zurücksetzen" }).click();
    await expect(page.locator(".alo-compare")).toHaveCount(0);
  });

for (const [width, reducedMotion] of [
  [320, "reduce"],
  [390, "no-preference"],
  [1280, "no-preference"],
] as const)
  test(`one dock picture dragged onto another melts into a folder (${width}, ${reducedMotion})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ reducedMotion, colorScheme: width === 390 ? "light" : "dark" });
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/areas");
    await page.getByRole("button", { name: "Dock bearbeiten" }).click();
    const rows = page.locator(".alo-shell-edit ol > li");
    const count = await rows.count();
    const names = await rows.locator("> span").allTextContents();
    const at = async (index: number) => {
      const box = (await rows.nth(index).locator("[data-melt]").boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    await rows.nth(1).scrollIntoViewIfNeeded();
    const [from, onto] = [await at(1), await at(0)];
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 10, from[1], { steps: 3 });
    // Close to each other, but not yet on top: the bridge is visible.
    await page.mouse.move(onto[0] + 22, onto[1] + (from[1] - onto[1]) * 0.45, { steps: 6 });
    await shot(page, `goo-${width}`);
    await page.mouse.move(...onto, { steps: 4 });
    await expect(page.locator("[data-melt-over]")).toHaveCount(1);
    await page.mouse.up();
    await expect(rows).toHaveCount(count - 1);
    await expect(rows.first()).toContainText(`${names[0]} & ${names[1]}`);
    await expect(page.locator(".alo-goo, .alo-goo-copy")).toHaveCount(0);
    const undo = page.getByRole("button", { name: "Rückgängig" });
    if (reducedMotion === "no-preference") {
      const transitions = await undo.evaluate((button) => {
        const toast = button.closest("[data-sonner-toast]");
        if (!toast) throw new Error("Missing undo toast");
        return [
          getComputedStyle(toast).transitionProperty,
          getComputedStyle(button).transitionProperty,
        ];
      });
      for (const properties of transitions) {
        expect(properties.split(",").map((property) => property.trim())).not.toContain("opacity");
        expect(properties).not.toBe("all");
      }
    }
    await shot(page, `goo-done-${width}`);
    expect(await problems(page)).toEqual([]);
    await undo.click();
    await expect(rows).toHaveCount(count);
    await expect(rows.first()).toContainText(names[0]);
  });

test("a picture Mira changed is compared locally until the media window closes", async ({
  member: page,
}) => {
  await page.route("**/_serverFn/**", (route) => {
    const body = route.request().postData();
    const sent = body && (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: object });
    const data = (sent && sent.data) as { capability?: string; requestId?: string } | undefined;
    const result = data?.capability
      ? {
          id: data.requestId,
          capability: data.capability,
          model: "test",
          kind: "image",
          url: "https://im.runware.ai/image/new.png",
          cost: 0.0123,
        }
      : { available: true, reason: "", models: [], capabilities: [] };
    return route.fulfill({ json: { result, context: {} } });
  });
  await page.route("https://im.runware.ai/**", (route) =>
    route.fulfill({ body: png(240, 160), contentType: "image/png" }),
  );
  await open(page, "/ai");
  await page.getByRole("button", { name: /KI-Zugang einrichten/ }).click();
  await expect(page.getByRole("dialog", { name: "KI-Anbieter" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Text und Medien/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: /Runware/ });
  await dialog.getByLabel("Fähigkeit").selectOption("image-editing");
  await dialog.getByLabel("Dein Auftrag").fill("Mach den Himmel heller");
  await dialog
    .locator("input[type=file]")
    .setInputFiles({ name: "alt.png", mimeType: "image/png", buffer: png() });
  await dialog.getByRole("button", { name: "Auftrag & Kosten prüfen" }).click();
  await dialog.getByRole("button", { name: /Kostenpflichtig starten/ }).click();
  const compare = dialog.getByRole("slider", { name: "Vorher und nachher vergleichen" });
  await compare.scrollIntoViewIfNeeded();
  await compare.press("Home");
  await expect(compare).toHaveValue("0");
  await expect(dialog.getByRole("img", { name: "Mira-Medienergebnis" })).toHaveCount(1);
  const shown = dialog.locator(".alo-compare");
  await expect.poll(async () => (await shown.boundingBox())!.width).toBeGreaterThan(150);
  const box = (await shown.boundingBox())!;
  expect(box.width).toBeGreaterThan(200);
  expect(box.width / box.height).toBeCloseTo(1.5, 1);
  await shot(page, "compare-mira");
  expect(await problems(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page
    .getByRole("button", { name: /Text und Medien/ })
    .first()
    .click();
  await expect(dialog.getByRole("img", { name: "Mira-Medienergebnis" })).toBeVisible();
  await expect(dialog.getByRole("slider", { name: "Vorher und nachher vergleichen" })).toHaveCount(
    0,
  );
  await expect(dialog.getByRole("region", { name: "Runware-Ergebnisse" })).toContainText(
    "0,0123 USD",
  );
  await expect(dialog.getByRole("img", { name: "Ausgewähltes Referenzbild" })).toHaveCount(0);
  await expect(dialog.getByText("Ausgewählt: alt.png")).toHaveCount(0);
  await expect(dialog.getByRole("region", { name: "Kostenfreigabe" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Auftrag & Kosten prüfen" })).toBeDisabled();
});
