import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

// Every row of the settings opens a window of its own and closes again.
for (const [path, least] of [
  ["/settings/profile", 2],
  ["/settings/apps", 1],
  ["/settings/appearance", 4],
  ["/settings/community", 4],
  ["/settings/notifications", 2],
  ["/settings/alo-lokal", 6],
  ["/settings/security", 3],
  ["/settings/support", 4],
] as const)
  test(`each row of ${path} opens its own window`, async ({ member: page }) => {
    test.slow();
    await fillAccount(page).then((tables) => {
      tables.postfach_items = [];
    });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addInitScript(() => localStorage.setItem("alo-theme-mode", "dark"));
    await open(page, path);
    const rows = page.locator("button.settings-fold");
    await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(least);
    for (let i = 0; i < (await rows.count()); i++) {
      const name = await rows.nth(i).locator("strong").innerText();
      await rows.nth(i).click();
      const window = page.getByRole("dialog", { name });
      const body = window.locator(".settings-window-body");
      await expect(body).toBeVisible();
      expect(await problems(page), name).toEqual([]);
      expect(await body.evaluate((one) => one.scrollWidth - one.clientWidth), name).toBe(0);
      if (process.env.ALO_SHOTS)
        await page.screenshot({
          path: `${process.env.ALO_SHOTS}/row-${path.split("/")[2]}-${i}.png`,
        });
      await page.keyboard.press("Escape");
      await expect(window).toHaveCount(0);
    }
  });

// What arrives later moves the window to its new height instead of making it jump.
test("a settings window glides when its content arrives", async ({ member: page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await fillAccount(page).then((tables) => {
    tables.postfach_items = [];
  });
  await open(page, "/settings/community");
  const row = page.getByRole("button", { name: /Gemeinsam spielen/ });
  await expect(row).toBeVisible();
  let arrive = () => {};
  const later = new Promise<void>((done) => (arrive = done));
  await page.route(/\/rest\/v1\//, async (route) => {
    await later;
    await route.fallback();
  });
  // A busy CI runner may draw only a few frames during a real 260–320ms glide.
  // Pause only the genuine expanding settings-height WAAPI animation, then drive
  // its own timeline at deterministic intervals. Never synthesize heights or replace
  // the product animation, and keep the original duration/easing and intrinsic-size checks.
  await page.evaluate(() => {
    const probe = { armed: false, animation: null as Animation | null };
    Object.assign(window, { settingsHeightProbe: probe });
    const nativeAnimate = Element.prototype.animate;
    Element.prototype.animate = function (
      this: Element,
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      const animation = nativeAnimate.call(this, keyframes, options);
      if (probe.armed && !probe.animation && this.matches(".settings-window")) {
        const frames = (animation.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
        const first = Number.parseFloat(String(frames[0]?.height ?? ""));
        const last = Number.parseFloat(String(frames.at(-1)?.height ?? ""));
        if (frames.length === 2 && Number.isFinite(first) && last - first > 50) {
          probe.animation = animation;
          animation.pause();
        }
      }
      return animation;
    };
  });
  await row.click();
  const box = page.locator(".settings-window");
  await expect(box).toBeVisible();
  const initialHeight = await box.evaluate(async (one: HTMLElement) => {
    // Let the real ResizeObserver record the initial skeleton height before releasing data.
    await new Promise<void>((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done())),
    );
    const probe = (
      window as unknown as {
        settingsHeightProbe: { armed: boolean; animation: Animation | null };
      }
    ).settingsHeightProbe;
    probe.armed = true;
    return one.offsetHeight;
  });
  arrive();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(
          (
            window as unknown as {
              settingsHeightProbe: { animation: Animation | null };
            }
          ).settingsHeightProbe.animation,
        ),
      ),
    )
    .toBe(true);
  const proof = await box.evaluate(async (one: HTMLElement) => {
    const animation = (
      window as unknown as {
        settingsHeightProbe: { animation: Animation };
      }
    ).settingsHeightProbe.animation;
    await animation.ready;
    const effect = animation.effect as KeyframeEffect;
    const frames = effect.getKeyframes();
    const timing = effect.getTiming();
    const duration = Number(timing.duration);
    const token = getComputedStyle(one).getPropertyValue("--alo-page-time").trim();
    const expectedDuration = Number.parseFloat(token) * (token.endsWith("ms") ? 1 : 1000);
    const first = Number.parseFloat(String(frames[0].height));
    const last = Number.parseFloat(String(frames.at(-1)!.height));
    const seen: number[] = [];
    // Sample actual layout while the actual easing curve progresses, not an array of calculated values.
    for (let step = 0; step < 32; step++) {
      animation.currentTime = (duration * step) / 32;
      // The offsetHeight read flushes real CSS animation/style/layout.
      seen.push(one.offsetHeight);
    }
    animation.finish();
    return {
      first,
      last,
      seen,
      duration,
      expectedDuration,
      easing: timing.easing.replace(/\s+/g, ""),
      sameTarget: effect.target === one,
      playState: animation.playState,
    };
  });
  expect(proof.sameTarget).toBe(true);
  expect(proof.duration).toBeGreaterThan(0);
  expect(proof.duration).toBe(proof.expectedDuration);
  expect(proof.easing).toBe("cubic-bezier(0.16,1,0.3,1)");
  expect(proof.first).toBe(initialHeight);
  expect(proof.last).toBeGreaterThan(proof.first + 50);
  expect(proof.seen[0]).toBe(proof.first);
  const intermediate = new Set(
    proof.seen.filter((height) => height > proof.first && height < proof.last),
  );
  expect(intermediate.size).toBeGreaterThanOrEqual(5);
  expect(proof.seen.every((height, i) => i === 0 || height >= proof.seen[i - 1])).toBe(true);
  expect(proof.playState).toBe("finished");
  const moving = () =>
    box.evaluate((one) => one.getAnimations().filter((m) => m.playState === "running").length);
  await expect.poll(moving).toBe(0);
  // Restored intrinsic layout, with no inline JS height or artificial held animation.
  expect(await box.evaluate((one: HTMLElement) => one.style.height)).toBe("");
  expect(await box.evaluate((one: HTMLElement) => one.offsetHeight)).toBe(proof.last);
});
