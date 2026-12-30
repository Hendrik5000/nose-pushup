import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { connectMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { answerWork } from "./mira-work";

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const modes = (page: Page) => page.getByRole("menu", { name: /Modus wechseln/ });
const openModes = (page: Page) => page.getByRole("button", { name: /Modus wechseln/ }).click();

async function shot(page: Page, name: string) {
  if (process.env.ALO_SHOTS)
    await page.screenshot({ path: `${process.env.ALO_SHOTS}/${name}.png`, fullPage: true });
}
async function fits(page: Page) {
  expect(await problems(page)).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}

for (const [scheme, width] of [
  ["light", 320],
  ["dark", 390],
  ["dark", 1280],
] as const)
  test(`Mira's agent plans, looks things up and only prepares (${scheme}, ${width})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height: 844 });
    await page.route("https://s.jina.ai/**", (route) =>
      route.fulfill({
        headers: cors,
        body: "Title: Laufen für Anfänger\nURL Source: https://lauf.example.org/plan\nDescription: Drei ruhige Läufe\n",
      }),
    );
    await page.route("https://r.jina.ai/**", (route) =>
      route.fulfill({ headers: cors, body: "Drei ruhige Läufe pro Woche reichen am Anfang." }),
    );
    const plan = ["Laufplan suchen", "Termine vorbereiten"];
    const work = await answerWork(page, [
      { tool: "update_plan", args: { steps: plan, finished: 0 } },
      { tool: "search_web", args: { query: "Laufplan Anfänger" } },
      { tool: "read_page", args: { url: "https://lauf.example.org/plan" } },
      { tool: "read_page", args: { url: "https://fremd.example.org/?daten=1" } },
      { tool: "look_at_alo", args: { area: "tasks" } },
      {
        tool: "propose_action",
        args: {
          action:
            '{"type":"createAloEntry","kind":"task","title":"Erster ruhiger Lauf","text":"20 Minuten locker"}',
        },
      },
      { tool: "update_plan", args: { steps: plan, finished: 2 } },
      { text: "**Drei ruhige Läufe** genügen am Anfang. Den ersten habe ich vorbereitet." },
    ]);

    await open(page, "/ai");
    await connectMira(page);
    await shot(page, `modes-${scheme}-${width}`);
    await openModes(page);
    await expect(modes(page).getByRole("menuitem", { name: /^Mira/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    for (const mode of await modes(page).getByRole("menuitem").all()) {
      const { x, width: wide, height } = (await mode.boundingBox())!;
      expect(height).toBeGreaterThanOrEqual(44);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + wide).toBeLessThanOrEqual(width);
    }
    await shot(page, `modes-open-${scheme}-${width}`);
    await modes(page)
      .getByRole("menuitem", { name: /^Agent/ })
      .click();
    await expect(page.getByRole("heading", { name: "Was soll ich erledigen?" })).toBeVisible();
    const start = page.getByRole("button", { name: "Loslegen" });
    await expect(start).toBeDisabled();
    await page.getByLabel("Dein Auftrag").fill("Hilf mir, mit dem Laufen anzufangen");
    // Gemini with an own key may cost money, so every task asks.
    await expect(start).toBeDisabled();
    await page.getByRole("checkbox", { name: /Mögliche Kosten/ }).check();
    await fits(page);
    await shot(page, `agent-start-${scheme}-${width}`);

    work.hold(3);
    await start.click();
    const now = page.getByRole("region", { name: "Mira arbeitet" });
    await expect(now.getByRole("button", { name: "Anhalten" })).toBeInViewport();
    // What happens is there to see while it happens, with nothing to unfold.
    await expect(
      now.getByRole("listitem").filter({ hasText: "Gelesen: lauf.example.org" }),
    ).toBeVisible();
    await expect(now.getByRole("region", { name: "Plan" }).getByRole("listitem")).toHaveText([
      "Laufplan suchenoffen",
      "Termine vorbereitenoffen",
    ]);
    await expect(now.getByText(/^0:\d\d · Anfrage 4 von höchstens 16$/)).toBeVisible();
    // The next task can already be written down, but not sent.
    await page.getByLabel("Nächster Auftrag").fill("Danach das Dehnen");
    await expect(page.getByRole("button", { name: "Loslegen" })).toHaveCount(0);
    await fits(page);
    // It keeps working while something else in Alo is open, and the switch says so.
    await openModes(page);
    await modes(page).getByRole("menuitem", { name: /^Code/ }).click();
    await page.getByRole("button", { name: /Alo Code\s+Modus wechseln\s+arbeitet gerade/ }).click();
    await modes(page)
      .getByRole("menuitem", { name: /^Agent.*arbeitet gerade/ })
      .click();
    await expect(now.getByRole("heading", { name: "Mira arbeitet" })).toBeVisible();
    await shot(page, `agent-working-${scheme}-${width}`);
    work.go();

    const report = page.getByRole("region", { name: "Ergebnis" });
    await expect(report).toContainText("Drei ruhige Läufe genügen am Anfang.");
    await expect(now).toHaveCount(0);
    // First what came out, then how: the steps stay folded until somebody wants them.
    const steps = page.getByText(/^So bin ich vorgegangen/);
    expect((await report.boundingBox())!.y).toBeLessThan((await steps.boundingBox())!.y);
    await expect(page.getByText("Gesucht: Laufplan Anfänger")).toBeHidden();
    await shot(page, `agent-result-${scheme}-${width}`);
    await expect(page.getByText(/^5 Schritte in 0:\d\d Min\.$/)).toBeVisible();
    await steps.click();
    await expect(page.getByRole("region", { name: "Plan" }).getByText("erledigt")).toHaveCount(2);
    await expect(page.getByText("Gesucht: Laufplan Anfänger")).toBeVisible();
    await expect(page.getByText(/Nicht geklappt: Nur Adressen/)).toBeVisible();
    await expect(page.getByText(/Nicht geklappt: Persönliche Daten/)).toBeVisible();
    await expect(page.getByRole("link", { name: "lauf.example.org" })).toBeVisible();
    await fits(page);
    await shot(page, `agent-done-${scheme}-${width}`);

    const kept = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(await kept()).not.toContain("Erster ruhiger Lauf");
    const card = page.getByRole("region", { name: "Zur Bestätigung" });
    await card.getByRole("button").first().click();
    await expect(card.getByRole("button", { name: "Rückgängig" })).toBeVisible();
    expect(await kept()).toContain("Erster ruhiger Lauf");
    // The consent was for one task only.
    await page.getByLabel("Nächster Auftrag").fill("Und jetzt?");
    await expect(start).toBeDisabled();
    expect(work.requests.every(({ purpose }) => purpose === "agent")).toBe(true);
  });

test("a task can be stopped, kept and used again", async ({ member: page }) => {
  const work = await answerWork(page, [{ text: "zu spät" }]);
  await open(page, "/mira-agent");
  await connectMira(page);
  const task = page.getByLabel("Dein Auftrag");
  await task.fill("Fasse mir die Woche zusammen");
  await page.getByRole("button", { name: "Diesen Auftrag merken" }).click();
  await page.getByLabel("Wie oft: Fasse mir die Woche zusammen").selectOption("day");
  await expect(page.getByText("Heute dran")).toBeVisible();
  await fits(page);
  await shot(page, "agent-saved");
  await task.fill("");
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(task).toHaveValue("Fasse mir die Woche zusammen");
  await expect(page.getByText("Heute dran")).toBeHidden();
  // Nothing was sent by keeping or taking it over.
  expect(work.requests).toHaveLength(0);

  await page.getByRole("checkbox", { name: /Mögliche Kosten/ }).check();
  work.hold();
  await page.getByRole("button", { name: "Loslegen" }).click();
  await page.getByRole("button", { name: "Anhalten" }).click();
  await expect(page.getByText("Angehalten.").first()).toBeVisible();
  work.go();
  await expect(page.getByRole("button", { name: "Loslegen" })).toBeVisible();
  await expect(page.getByText("zu spät")).toHaveCount(0);
  await page.getByRole("button", { name: "Neu anfangen" }).click();
  await expect(page.getByRole("heading", { name: "Was soll ich erledigen?" })).toBeVisible();
});

test("without a model the agent shows the way to one", async ({ member: page }) => {
  await open(page, "/mira-agent");
  await expect(page.getByRole("link", { name: "KI-Zugang einrichten" })).toBeVisible();
  await page.getByLabel("Dein Auftrag").fill("Etwas");
  await expect(page.getByRole("button", { name: "Loslegen" })).toBeDisabled();
});

test("a click beside the dock never reaches what is hidden behind it", async ({ member: page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  for (const path of ["/mira-agent", "/training"]) {
    await open(page, path);
    const dock = page.locator(".alo-shell-dock");
    await expect(dock).toBeVisible();
    const inDock = await dock.evaluate((element) =>
      [100, 200, 1100, 1200].map((x) =>
        element.contains(document.elementFromPoint(x, innerHeight - 20)),
      ),
    );
    expect(inDock).toEqual([true, true, true, true]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "no sideways scrolling",
    ).toBe(true);
  }
});
