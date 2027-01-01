import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const header = (page: Page) => page.locator("main.alo-mira-sketch-page .alo-mira-sketch-header");
const hint = (page: Page) =>
  header(page).getByRole("link", { name: /Zum Event: Alo Silvester 2027/ });
const markColors = (page: Page) =>
  header(page)
    .locator(".alo-mira-companion-header .mira-mark stop")
    .evaluateAll((stops) => stops.map((stop) => getComputedStyle(stop).stopColor));

async function expectSeasonHeader(page: Page) {
  const thread = page.locator(".alo-classic-mira-messages, .sport-chat-stage");
  const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
  await expect(hint(page)).toHaveCount(1);
  await expect(hint(page)).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Alo Silvester 2027" })).toHaveCount(0);
  await expect(page.locator(".mira-season-accent")).toHaveCount(1);
  await expect
    .poll(async () => {
      const [top, event, messages, input] = await Promise.all([
        header(page).boundingBox(),
        hint(page).boundingBox(),
        thread.boundingBox(),
        field.boundingBox(),
      ]);
      if (!top || !event || !messages || !input) return false;
      const viewport = page.viewportSize()!;
      return (
        event.y >= top.y - 1 &&
        event.y + event.height <= top.y + top.height + 1 &&
        event.height >= 44 &&
        top.y + top.height <= messages.y + 1 &&
        messages.height >= 20 &&
        top.y + top.height <= input.y + 1 &&
        input.y + input.height <= viewport.height + 1 &&
        event.x >= 0 &&
        event.x + event.width <= viewport.width + 1
      );
    })
    .toBe(true);
  await hint(page).click({ trial: true });
}

for (const [width, design, scheme, gold, violet] of [
  [320, "hig", "dark", "rgb(255, 224, 154)", "rgb(196, 181, 253)"],
  [390, "performance", "light", "rgb(138, 87, 0)", "rgb(104, 66, 177)"],
] as const)
  test(`Mira itself changes with Berlin New Year, not a notification (${width}, ${design})`, async ({
    member: page,
  }) => {
    await page.addInitScript(
      ([style, mode]) => {
        localStorage.setItem("np-design-style", style);
        localStorage.setItem("alo-theme-mode", mode);
      },
      [design, scheme],
    );
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 780 });
    await page.clock.setFixedTime(new Date("2027-01-02T00:00:00+01:00"));
    const requests = await fillMira(page);
    await open(page, "/ai");
    await expect(header(page).locator(".alo-mira-companion-header .mira-mark")).toBeVisible();
    await expect(page.locator(".mira-season-accent")).toHaveCount(0);
    const ordinary = await markColors(page);
    const ordinaryHeader = await header(page).evaluate(
      (node) => getComputedStyle(node).backgroundImage,
    );

    const changeDate = async (date: string) => {
      await page.clock.setFixedTime(new Date(date));
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    };
    await changeDate("2026-12-31T23:59:50+01:00");
    await expect(hint(page)).toHaveAttribute("data-season-phase", "countdown");
    await expect(hint(page)).toContainText("Silvester · 00:10");
    await expect(hint(page)).toHaveAccessibleName(
      /^Silvester · 00:10 · Zum Event: Alo Silvester 2027/,
    );
    await expect
      .poll(() => markColors(page))
      .toEqual([gold, scheme === "dark" ? "rgb(250, 207, 101)" : "rgb(149, 88, 11)", violet]);
    expect(await markColors(page)).not.toEqual(ordinary);
    expect(await header(page).evaluate((node) => getComputedStyle(node).backgroundImage)).toContain(
      "radial-gradient",
    );
    await expect(hint(page)).toHaveCSS("animation-name", "none");
    await expectSeasonHeader(page);

    const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
    await field.fill("1RM 100 kg x 5");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    await expect(
      page.getByText("Geschätztes 1RM: 116,67 kg.", { exact: false }).first(),
    ).toBeVisible();
    const question = page.locator(".mi-question").filter({ hasText: "1RM 100 kg x 5" }).last();
    await question.scrollIntoViewIfNeeded();
    await expectSeasonHeader(page);
    expect(requests).toHaveLength(0);

    // The event remains part of the header in a short focused viewport, not over the input.
    await field.focus();
    await page.setViewportSize({ width, height: 420 });
    await expectSeasonHeader(page);
    await field.fill("Entwurf");
    await expect(field).toHaveValue("Entwurf");
    await page.setViewportSize({ width, height: 780 });

    await changeDate("2027-01-01T00:00:00+01:00");
    await expect(hint(page)).toHaveAttribute("data-season-phase", "celebrating");
    await expect(hint(page)).toHaveAccessibleName(
      /^Silvester · 2027 · Zum Event: Alo Silvester 2027 · Frohes neues Jahr!$/,
    );
    await expect(hint(page)).toContainText("Silvester · 2027");
    await expectSeasonHeader(page);

    if (width === 320) {
      await hint(page).click();
      await expect(page).toHaveURL(/\/season$/);
    } else {
      await changeDate("2027-01-02T00:00:00+01:00");
      await expect(page.locator(".mira-season-accent")).toHaveCount(0);
      await expect.poll(() => markColors(page)).toEqual(ordinary);
      expect(await header(page).evaluate((node) => getComputedStyle(node).backgroundImage)).toBe(
        ordinaryHeader,
      );
      await expect(field).toHaveValue("Entwurf");
    }
    expect(requests).toHaveLength(0);
  });
