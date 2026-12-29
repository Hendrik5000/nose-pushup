import type { Locator, Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const text = (sentences: number) =>
  Array.from({ length: sentences }, (_, n) => `Das ist Satz Nummer ${n + 1}.`).join(" ");
const LONG = text(30);

/** How much of the text lies outside the field, downwards and sideways. */
const hidden = (field: Locator) =>
  field.evaluate((node) => [
    Math.max(0, node.scrollHeight - node.clientHeight - 1),
    Math.max(0, node.scrollWidth - node.clientWidth - 1),
  ]);
const height = async (field: Locator) => (await field.boundingBox())!.height;
const shot = (page: Page, name: string) =>
  process.env.ALO_SHOTS
    ? page.screenshot({ path: `${process.env.ALO_SHOTS}/${name}.png` })
    : undefined;

/** Fields next to a conversation stop at the edge of the screen and have their own test. */
const COMPOSERS = /Frage an Mira|Nachricht in Nexus|Nachricht an den Coach/;

type Place = [path: string, prepare?: (page: Page) => Promise<unknown>, inside?: string];
const workspace = (button: RegExp) => (page: Page) =>
  page.getByRole("button", { name: button }).first().click({ timeout: 20_000 });
const dialog = "[role=dialog]";
/** The personal tools stand in the menu of the workspace, behind "Alle". */
const personalTools = async (page: Page) => {
  await workspace(/Tagesübersicht/)(page);
  await page.getByRole("dialog").getByRole("button", { name: /Alle/ }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Persönliche Werkzeuge/ })
    .click({ timeout: 20_000 });
  await page.getByRole("dialog").getByRole("button", { name: "Lernkarten", exact: true }).click();
};
const PLACES: Place[][] = [
  [["/dashboard"], ["/clubs"], ["/training"], ["/tools"], ["/gta6#map"]],
  [
    ["/tools", workspace(/Tagesübersicht/), dialog],
    ["/tools", workspace(/Schnell speichern/), dialog],
    ["/tools", personalTools, dialog],
    ["/tools?tool=diary", undefined, dialog],
    ["/tools?tool=shopping", undefined, dialog],
    ["/tools?tool=cards", undefined, dialog],
  ],
];

for (const width of [320, 1280])
  for (const [part, places] of PLACES.entries())
    test(`long text makes a field taller instead of scrolling (${width}px, ${part + 1}/2)`, async ({
      member: page,
    }) => {
      test.slow();
      (await fillAccount(page)).postfach_items = [];
      await page.setViewportSize({ width, height: 900 });
      let count = 0;
      for (const [path, prepare, inside = "main"] of places) {
        await open(page, path);
        await prepare?.(page);
        const area = page.locator(inside).last();
        const fields = area.locator("textarea:enabled").filter({ visible: true });
        // The part may still be loading, and its folds appear only with it.
        await expect(async () => {
          await area.evaluate((node) => {
            for (const fold of node.querySelectorAll("details")) fold.setAttribute("open", "");
          });
          await expect(fields.first(), `${path} ${prepare}`).toBeVisible({ timeout: 500 });
        }).toPass({ timeout: 30_000 });
        for (const field of await fields.all()) {
          const name = await field.evaluate(
            (node: HTMLTextAreaElement) =>
              `${location.pathname}${location.search} ${node.labels?.[0]?.innerText.trim() || node.ariaLabel || node.placeholder}`,
          );
          if (COMPOSERS.test(name)) continue;
          const max = Number(await field.getAttribute("maxlength")) || LONG.length;
          const before = await height(field);
          expect.soft(before, name).toBeGreaterThanOrEqual(44);
          await field.fill(LONG.slice(0, max));
          expect.soft(await hidden(field), name).toEqual([0, 0]);
          if (max > 250) expect.soft(await height(field), name).toBeGreaterThan(before);
          if (max > 250) await shot(page, `${width}-${name.replace(/\W+/g, "-")}`);
          await field.fill("");
          expect.soft(await height(field), name).toBeCloseTo(before, 0);
          test.info().annotations.push({ type: "field", description: name });
          count++;
        }
      }
      expect(count).toBeGreaterThanOrEqual(places.length);
    });

const CHATS: [string, string, string][] = [
  ["/ai", "Deine Frage an Mira", "Nachricht senden"],
  ["/coach", "Nachricht an den Coach", "Senden"],
  ["/chat", "Nachricht in Nexus Chat", "Nachricht senden"],
];
for (const [path, name, action] of CHATS)
  test(`${path}: a message shows as a whole and can always be sent`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, path);
      if (path === "/chat") await page.locator(".nx-chat", { hasText: "Jonas" }).last().click();
      const field = page.getByRole("textbox", { name });
      const send = page.getByRole("button", { name: action, exact: true });
      await expect(field).toBeVisible();
      const [low, narrow] = [await height(field), (await field.boundingBox())!.width];

      await field.pressSequentially("Hallo");
      expect(await height(field)).toBeCloseTo(low, 0);
      await field.fill(text(8));
      await expect.poll(() => hidden(field)).toEqual([0, 0]);
      expect(await height(field)).toBeGreaterThan(low);
      if (width < 500) {
        // The buttons make room, so the text has the whole width.
        await expect
          .poll(async () => (await field.boundingBox())!.width)
          .toBeGreaterThan(narrow + 40);
        await expect
          .poll(async () => (await send.boundingBox())!.y)
          .toBeGreaterThanOrEqual((await field.boundingBox())!.y + (await height(field)) - 1);
      }
      await shot(page, `chat-${path.slice(1)}-${width}`);

      await field.fill(text(200));
      await expect(send).toBeInViewport({ ratio: 1 });
      await field.fill("");
      await expect.poll(() => height(field)).toBeCloseTo(low, 0);
      await expect.poll(async () => (await field.boundingBox())!.width).toBeCloseTo(narrow, 0);
    }
  });

test("Mira's empty field is one line, also with a wider font", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await open(page, "/ai");
  const field = page.getByRole("textbox", { name: "Deine Frage an Mira" });
  await expect(field).toBeVisible();
  const low = await height(field);
  await page.addStyleTag({ content: "textarea { letter-spacing: 1.5px !important }" });
  expect(await height(field)).toBeCloseTo(low, 0);
  await field.fill("Hallo");
  await expect.poll(() => height(field)).toBeCloseTo(low, 0);
});

test("a browser that cannot size fields itself gets the same", async ({ member: page }) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...args: [string, string?]) =>
      args[0] !== "field-sizing" && supports(...(args as [string, string]));
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "html textarea { field-sizing: fixed !important }";
      document.head.append(style);
    });
  });
  await open(page, "/tools?tool=diary");
  const field = page.getByRole("textbox", { name: "Heute", exact: true });
  const low = await height(field);
  await field.fill(LONG);
  await expect.poll(() => hidden(field)).toEqual([0, 0]);
  expect(await height(field)).toBeGreaterThan(low);
  await field.fill("");
  await expect.poll(() => height(field)).toBeCloseTo(low, 0);
});

test("a one-line field wraps, and Enter sends it instead of starting a new line", async ({
  member: page,
}) => {
  await open(page, "/tools?tool=shopping");
  const field = page.getByRole("textbox", { name: "Was fehlt?" });
  await field.fill("");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await field.fill("Milch\nBrot");
  await expect(field).toHaveValue("Milch Brot");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await expect(page.getByRole("dialog").getByText(/Milch/).first()).toBeVisible();
});
