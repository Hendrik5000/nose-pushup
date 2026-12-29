import { existsSync } from "node:fs";
import type { Page } from "@playwright/test";
import { open } from "./checks";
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

test("Mira's voice view reacts to recognised speech and rests in silence", async ({
  member: page,
}) => {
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
  await open(page, "/ai");
  await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
  await page.getByRole("button", { name: "Freisprechen mit Mira" }).click();
  const view = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
  await expect(view).toBeVisible();
  const start = view.getByRole("button", { name: /starten|sprechen/i });
  if (await start.count()) await start.first().click();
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
