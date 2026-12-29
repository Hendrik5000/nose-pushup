import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { fillMira, connectMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Phones and wide screens have their own tests; a tablet sits on the edge between both layouts. */
for (const [width, height] of [
  [768, 1024],
  [820, 1180],
  [1024, 768],
] as const)
  test.describe(`on a tablet, ${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true });

    test("the main pages fit and are readable", async ({ member: page }) => {
      test.setTimeout(120_000);
      const tables = await fillAccount(page);
      tables.postfach_items = [];
      for (const path of [
        "/dashboard",
        "/training",
        "/chat",
        "/health",
        "/marketplace",
        "/clubs",
      ]) {
        await open(page, path);
        expect([path, await fits(page)]).toEqual([path, true]);
        const issues = await problems(page);
        if (path === "/marketplace" && issues.length) {
          const diagnostics = await page.evaluate((names) => {
            const row = [...document.querySelectorAll("button[aria-label]")].find((button) =>
              names.some((name) => name.endsWith(button.getAttribute("aria-label") ?? "")),
            );
            const icon = row?.querySelector("svg");
            if (!icon) return null;
            const rect = icon.getBoundingClientRect();
            const style = getComputedStyle(icon);
            const stack = document
              .elementsFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
              .slice(0, 10)
              .map((element) => element.tagName + "." + (element.getAttribute("class") ?? ""));
            return {
              name: row?.getAttribute("aria-label"),
              rect: rect.toJSON(),
              color: style.color,
              opacity: style.opacity,
              stroke: style.stroke,
              visibility: style.visibility,
              stack,
              bars: [...document.querySelectorAll(".app-homebar, .alo-shell-dock")].map((bar) => ({
                className: bar.className,
                rect: bar.getBoundingClientRect().toJSON(),
                background: getComputedStyle(bar).backgroundColor,
                pointerEvents: getComputedStyle(bar).pointerEvents,
              })),
            };
          }, issues);
          console.info("Marketplace icon layout diagnostics", JSON.stringify(diagnostics));
        }
        expect([path, issues]).toEqual([path, []]);
      }
    });

    test("a message is sent, a workout is saved, and Mira answers", async ({ member: page }) => {
      const tables = await fillAccount(page);
      tables.postfach_items = [];
      await open(page, "/chat");
      await page
        .getByRole("button", { name: /Mia Sommerfeld/ })
        .first()
        .click();
      await page.getByRole("textbox", { name: "Nachricht in Nexus Chat" }).fill("Gruß vom Tablet");
      await page.getByRole("button", { name: "Nachricht senden" }).click();
      const thread = page.getByLabel("Nachrichtenverlauf");
      await expect(thread.getByText("Gruß vom Tablet")).toBeVisible();
      expect(tables.messages.filter((one) => one.content === "Gruß vom Tablet")).toHaveLength(1);

      const before = tables.workouts.length;
      await page.goto("/workout/pushup?mode=manual");
      await page.getByRole("spinbutton", { name: "Anzahl der Liegestütze" }).fill("12");
      await page.getByRole("button", { name: /speichern/i }).click();
      await page.getByRole("button", { name: /^6 von 10/ }).click();
      await expect.poll(() => tables.workouts.length).toBe(before + 1);

      await fillMira(page, () => "Antwort auf dem Tablet.");
      await page.goto("/ai");
      const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
      await expect(field).toBeVisible();
      await connectMira(page);
      await field.fill("Passt das so?");
      await page.getByRole("button", { name: "Nachricht senden" }).click();
      await expect(page.getByText("Antwort auf dem Tablet.").first()).toBeVisible();
    });
  });
