import { ALO_TOOLS } from "../../src/lib/alo-tools";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const pages = [
  "/ai",
  "/chat",
  "/areas",
  "/dashboard",
  "/training",
  "/exercises",
  "/programs",
  "/coach",
  "/calisthenics",
  "/run",
  "/health",
  "/tools",
  "/postfach",
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/season",
  "/clubs",
  "/mira-devices",
  "/mira-agent",
  "/alo-code",
  "/games",
  "/gta6",
  "/alarm",
  "/browser",
  "/profile",
  "/settings/appearance",
  "/settings/apps/mira",
  "/settings/apps/nexus",
  "/settings/apps/health",
  "/marketplace",
  "/football",
  "/sports",
  "/workout/pushup?mode=manual",
  ...Object.keys(ALO_TOOLS).map((tool) => `/tools?tool=${tool}`),
];

/** Words that stand on two lines or leave the screen. A hyphen or slash may end a line. */
function tornWords() {
  for (const details of document.querySelectorAll("details")) details.open = true;
  const found = new Set<string>();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const parent = node.parentElement!;
    if (parent.closest("script, style, pre, code, .sr-only, [aria-live]:empty")) continue;
    if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const line = parent.closest<HTMLElement>(
      "span, small, strong, b, p, a, button, h1, h2, h3, dt",
    );
    const name = line?.textContent?.trim() ?? "";
    if (
      line &&
      line.clientWidth > 1 &&
      /^[\p{L}\p{N}]+$/u.test(name) &&
      line.scrollWidth > line.clientWidth + 1
    )
      if (getComputedStyle(line).textOverflow === "ellipsis") found.add(`short: ${name}`);
    for (const { 0: word, index } of (node as Text).data.matchAll(/[\p{L}\p{N}]{3,}/gu)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const places = [...range.getClientRects()].filter(({ width }) => width > 0);
      if (places.length < 1) continue;
      const lines = new Set(places.map(({ top }) => Math.round(top)));
      const where = `${parent.tagName.toLowerCase()}.${String(parent.className).split(" ").slice(0, 3).join(".")}`;
      if (lines.size > 1) found.add(`torn: ${word} (${where})`);
      const { left, right } = range.getBoundingClientRect();
      for (let box: Element | null = parent; box; box = box.parentElement) {
        const { overflowX, textOverflow } = getComputedStyle(box);
        if (/auto|scroll/.test(overflowX) || textOverflow === "ellipsis") break;
        const edge = box === document.documentElement || /hidden|clip/.test(overflowX);
        if (!edge && !box.matches("button, a, li, article, section, dd, dt")) continue;
        const area = box.getBoundingClientRect();
        // A strip that slides or a part that is folded away is not cut off by accident.
        if (area.width < 40 || right < area.left || left > area.right) break;
        if (right > area.right + 1.5 || left < area.left - 1.5) {
          found.add(
            `cut: ${word} (${where}) by ${box.tagName.toLowerCase()}.${String(box.className).split(" ").slice(0, 3).join(".")}`,
          );
          break;
        }
      }
    }
  }
  return [...found];
}

for (const part of [0, 1, 2, 3, 4, 5])
  test(`no word is torn apart (${part + 1}/6)`, async ({ member: page }) => {
    test.setTimeout(150_000);
    (await fillAccount(page)).postfach_items = [];
    for (const path of pages.filter((_, index) => index % 6 === part)) {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, path);
      if (path.includes("?tool=")) await expect(page.getByRole("dialog")).toBeVisible();
      for (const font of ["", "DejaVu Sans"]) {
        // Phones draw wider letters than the build server, so every width is checked twice.
        if (font)
          await page.addStyleTag({ content: `body * { font-family: "${font}" !important; }` });
        for (const width of [390, 360, 320]) {
          await page.setViewportSize({ width, height: 844 });
          await page.waitForTimeout(200);
          const torn = await page.evaluate(tornWords);
          expect.soft(torn, `${path} at ${width} px ${font}`).toEqual([]);
        }
      }
    }
  });
