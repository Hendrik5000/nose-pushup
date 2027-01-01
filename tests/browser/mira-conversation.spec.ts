import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { giveVoices } from "./voices";

const answer =
  "Morgen wird es in Hamburg **mild**, mit etwas Wind am Nachmittag. " +
  "Für deinen Lauf passt der Vormittag am besten.\n\nSoll ich ihn eintragen?";

async function talk(page: Page) {
  let release = () => {};
  const thought = new Promise<void>((resolve) => (release = resolve));
  await fillMira(page, async () => {
    await thought;
    return answer;
  });
  const voices = await giveVoices(page);
  await open(page, "/ai");
  await connectMira(page);
  await page.getByRole("button", { name: "Sprachgespräch mit Mira starten" }).click();
  const view = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
  return { ...voices, view, text: view.getByRole("log", { name: "Transkript" }), answer: release };
}

for (const [width, height, scheme] of [
  [320, 568, "dark"],
  [390, 844, "light"],
  [1280, 800, "dark"],
] as const)
  test(`a conversation by voice can be read along (${width}px, ${scheme})`, async ({
    member: page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height });
    const { view, text, ...mira } = await talk(page);
    const inView = async () => {
      expect(await problems(page)).toEqual([]);
      // One surface up to every edge, and nothing that is read touches an edge.
      expect(await view.boundingBox()).toEqual({ x: 0, y: 0, width, height });
      for (const line of await text.locator("p").all()) {
        const box = (await line.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(16);
        expect(box.x + box.width).toBeLessThanOrEqual(width - 16);
      }
      const boxes = await view.getByRole("button").evaluateAll((all) =>
        all.map((one) => {
          const { top, bottom, left, right } = one.getBoundingClientRect();
          return { top, bottom, left, right };
        }),
      );
      // Making it small, the text, the microphone and the way out: one of them closes.
      expect(boxes).toHaveLength(4);
      for (const box of boxes) {
        expect(box.bottom).toBeLessThanOrEqual(height - 16);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
        expect(box.right - box.left).toBeGreaterThanOrEqual(44);
      }
    };
    const shot = async (name: string) => {
      await inView();
      if (process.env.ALO_SHOTS)
        await page.screenshot({ path: `${process.env.ALO_SHOTS}/talk-${width}-${name}.png` });
    };

    await expect(view).toContainText("Ich höre zu. Sprich einfach los.");
    await expect(text).toHaveCount(0);
    await shot("1-listening");

    await mira.say("Wie wird das Wetter");
    await expect(text).toContainText("Wie wird das Wetter");
    await shot("2-hearing");

    await mira.say("Wie wird das Wetter morgen in Hamburg?", true);
    await expect(view).toContainText("Mira denkt nach");
    await expect(text.locator("p").first()).toContainText("morgen in Hamburg?");
    await shot("3-thinking");

    mira.answer();
    await expect(view).toContainText("Mira spricht");
    await expect(text).toContainText("Morgen wird es in Hamburg mild");
    await expect(text.locator("mark")).toHaveCount(0);
    await mira.reach("Wind");
    await expect(text.locator("mark")).toHaveText("Wind");
    await shot("4-speaking");
    await mira.reach("eintragen");
    await expect(text.locator("mark")).toBeInViewport();
    expect((await mira.spoken()).join(" ")).not.toContain("**");

    // Her answer stays to be read when the next question comes.
    await mira.finish();
    await expect(view).toContainText("Ich höre zu.");
    await expect(text.locator("mark")).toHaveCount(0);
    await expect(text).toContainText("Soll ich ihn eintragen?");
    await mira.say("Ja, um neun Uhr");
    await expect(text.locator("p")).toHaveCount(3);
    await expect(text.locator("p").last()).toBeInViewport();
    await shot("5-next");

    // Without the text her face has the middle again: larger on a phone, moved over on a computer.
    const middle = async () => {
      const box = (await view.locator(".mira-voice-orb").boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const aside = await middle();
    await view.getByRole("button", { name: "Transkript" }).click();
    await expect(text).toHaveCount(0);
    await expect.poll(async () => Math.abs((await middle()).x - width / 2)).toBeLessThan(2);
    if (width < 900) expect((await middle()).y).toBeGreaterThan(aside.y + 40);
    else expect(aside.x).toBeLessThan(width / 2 - 100);
    await view.getByRole("button", { name: "Transkript" }).click();
    await expect(text).toContainText("Soll ich ihn eintragen?");

    await view.getByRole("button", { name: "Mikrofon ausschalten" }).click();
    await expect(view).toContainText("Das Mikrofon ist aus.");
    // The last words were never sent, so they do not stay as if they were.
    await expect(text).not.toContainText("neun Uhr");
    await shot("6-off");
    await view.getByRole("button", { name: "Zum Mira-Chat zurückkehren" }).click();
    await expect(view).toHaveCount(0);
  });

test("Mira's face moves with the words, and only while something is going on", async ({
  member: page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { view, ...mira } = await talk(page);
  const moving = () =>
    view.locator(".mira-voice-orb").evaluate((orb) =>
      orb
        .getAnimations({ subtree: true })
        .map((one) => (one as CSSAnimation).animationName)
        .filter(Boolean),
    );
  await expect(view).toContainText("Ich höre zu");
  await expect.poll(moving).toContain("mira-voice-breath");
  expect(await moving()).not.toContain("mira-voice-ring");
  await mira.say("Wie wird");
  await expect.poll(moving).toContain("mira-voice-ring");
  // Silence: the ring runs out and no new one comes.
  await expect.poll(moving).not.toContain("mira-voice-ring");
  await mira.say("Wie wird das Wetter?", true);
  await expect.poll(moving).toContain("mira-voice-think");
  mira.answer();
  await expect(view).toContainText("Mira spricht");
  await expect.poll(moving).toContain("mira-voice-talk");
  // The ring of light belongs to her voice and goes with it.
  await expect(view.locator(".mira-voice-halo")).toHaveCount(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/halo.png` });
  await mira.finish();
  await expect(view.locator(".mira-voice-halo")).toHaveCount(0);
  await view.getByRole("button", { name: "Mikrofon ausschalten" }).click();
  await expect(view).toContainText("Das Mikrofon ist aus.");
  await expect.poll(moving).toEqual([]);
});

test("someone who scrolls back in the transcript is left there", async ({ member: page }) => {
  await page.setViewportSize({ width: 390, height: 568 });
  const { text, ...mira } = await talk(page);
  await mira.say("Wie wird das Wetter morgen in Hamburg? ".repeat(8), true);
  mira.answer();
  await mira.reach("Vormittag");
  await expect(text.locator("mark")).toBeInViewport();
  await text.focus();
  await page.keyboard.press("Home");
  await expect.poll(() => text.evaluate((box) => box.scrollTop)).toBe(0);
  await mira.reach("eintragen");
  await expect(text.locator("mark")).toHaveText("eintragen?");
  expect(await text.evaluate((box) => box.scrollTop)).toBe(0);
});
