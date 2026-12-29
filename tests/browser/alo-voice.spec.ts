import { existsSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const bundled = "/opt/pw-browsers/chromium";
// Chromium plays a beep once a second into this microphone; nothing is recorded in the room.
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    ...(existsSync(bundled) ? { executablePath: bundled } : {}),
  },
});

/** The loudest and quietest value a meter shows within two seconds. */
const range = (page: Page) =>
  page.getByLabel("Mikrofonpegel").evaluate(async (meter: HTMLMeterElement) => {
    const seen: number[] = [];
    for (let step = 0; step < 40; step++) {
      seen.push(meter.value);
      await new Promise((next) => setTimeout(next, 50));
    }
    return { low: Math.min(...seen), high: Math.max(...seen) };
  });

test("the wave follows what the microphone and the recording really contain", async ({
  member: page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "/areas");
  await page.getByRole("link", { name: "App-Bibliothek", exact: true }).first().press("Shift+F10");
  await page.getByRole("button", { name: "Notiz oder Aufnahme erstellen" }).click();
  await page.getByRole("button", { name: "Sprachnotiz aufnehmen" }).click();
  await expect(page.getByLabel("Mikrofonpegel")).toBeVisible();
  const spoken = await range(page);
  expect(spoken.high).toBeGreaterThan(0.05);
  expect(spoken.low).toBeLessThan(spoken.high / 3);
  await page.getByRole("button", { name: "Aufnahme stoppen" }).click();
  await expect(page.getByLabel("Mikrofonpegel")).toHaveCount(0);
  const player = page.locator("audio");
  await player.evaluate((one: HTMLAudioElement) => {
    one.loop = true;
    return one.play();
  });
  await expect(page.getByLabel("Mikrofonpegel")).toBeVisible();
  const played = await range(page);
  expect(played.high).toBeGreaterThan(0.05);
  expect(played.low).toBeLessThan(played.high / 3);
  await player.evaluate((one: HTMLAudioElement) => one.pause());
  await expect(page.getByLabel("Mikrofonpegel")).toHaveCount(0);
});

/** A browser that recognises what the test says with `say`. */
async function hears(page: Page) {
  await page.addInitScript(() => {
    class Recognition {
      onstart: (() => void) | null = null;
      onresult: ((event: unknown) => void) | null = null;
      onerror = null;
      onend: (() => void) | null = null;
      start() {
        this.onstart?.();
        Object.assign(window, {
          say: (transcript: string) =>
            this.onresult?.({
              resultIndex: 0,
              results: [Object.assign([{ transcript }], { isFinal: false })],
            }),
        });
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Recognition, webkitSpeechRecognition: Recognition });
  });
}

test("Mira's voice view reacts to recognised speech and rests in silence", async ({
  member: page,
}) => {
  await hears(page);
  await open(page, "/ai");
  // One tap on the last button of the composer, and she listens.
  await page.getByRole("button", { name: "Sprachgespräch mit Mira starten" }).click();
  const view = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
  await expect(view).toContainText("Ich höre zu");
  await page.waitForFunction(() => "say" in window);
  await expect(view.locator(".alo-speech-pulse")).toHaveCount(0);
  const say = (text: string) =>
    page.evaluate((text) => (window as unknown as { say(text: string): void }).say(text), text);
  await say("Wie");
  await expect(view.locator(".alo-speech-pulse")).toHaveCount(1);
  const first = await view.locator(".alo-speech-pulse").elementHandle();
  await say("Wie wird das Wetter");
  // A new pulse for new words, not one that runs on by itself.
  await expect.poll(() => first!.evaluate((one) => one.isConnected)).toBe(false);
});

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
  [1280, "light"],
] as const)
  test(`speaking with Mira is the last button of her composer (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    await hears(page);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/ai");
    const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
    const voice = page.getByRole("button", { name: "Sprachgespräch mit Mira starten" });
    const send = page.getByRole("button", { name: "Nachricht senden" });
    const end = async (one: Locator) => {
      const form = await page.locator("form.alo-mira-capsule-composer").boundingBox();
      const box = await one.boundingBox();
      return form!.x + form!.width - (box!.x + box!.width);
    };
    const shot = async (name: string) => {
      expect(await problems(page)).toEqual([]);
      if (process.env.ALO_SHOTS)
        await page.screenshot({ path: `${process.env.ALO_SHOTS}/voice-${width}-${name}.png` });
    };

    await expect(async () => {
      const [left, right] = [(await send.boundingBox())!, (await voice.boundingBox())!];
      expect(right.width).toBeGreaterThanOrEqual(44);
      expect(right.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(right.y + right.height - (left.y + left.height))).toBeLessThan(2);
      expect(right.x - (left.x + left.width)).toBeGreaterThanOrEqual(0);
      expect(right.x - (left.x + left.width)).toBeLessThan(16);
      expect(await end(voice)).toBeLessThan(16);
    }).toPass();
    const edge = await end(voice);
    await shot("empty");

    // With something to send it folds away, and the send button takes its place.
    for (const [name, text] of [
      ["short", "Hallo"],
      ["long", "Plane mein Training für morgen und denk an die Schultern. ".repeat(3)],
    ] as const) {
      await field.fill(text);
      await expect(voice).toBeHidden();
      await expect.poll(async () => Math.abs((await end(send)) - edge)).toBeLessThan(2);
      await shot(name);
    }
    await field.fill("");
    await expect(voice).toBeVisible();
    await expect.poll(async () => Math.abs((await end(voice)) - edge)).toBeLessThan(2);

    await voice.click();
    const view = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
    await expect(view).toContainText("Ich höre zu");
    await view.getByRole("button", { name: "Zum Mira-Chat zurückkehren", exact: true }).click();
    await expect(view).toHaveCount(0);
  });

test("the buttons slide to the right while the voice button folds away", async ({
  member: page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/ai");
  const send = page.getByRole("button", { name: "Nachricht senden" });
  await expect(page.locator(".mira-voice-start")).toBeVisible();
  const from = (await send.boundingBox())!.x;
  await send.evaluate((one) => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      seen.push(one.getBoundingClientRect().x);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByRole("textbox", { name: "Deine Frage an Mira" }).fill("Hallo");
  await expect.poll(async () => (await send.boundingBox())!.x - from).toBeGreaterThan(46);
  const between = await page.evaluate(
    (from) =>
      (window as unknown as { seen: number[] }).seen.filter((x) => x > from + 3 && x < from + 44)
        .length,
    from,
  );
  expect(between).toBeGreaterThan(0);
});
