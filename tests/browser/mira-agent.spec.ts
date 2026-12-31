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
    const start = page.getByRole("button", { name: "Auftrag starten" });
    await expect(start).toBeDisabled();
    await expect(page.locator(".alo-horizon")).toBeVisible();
    await fits(page);
    await shot(page, `agent-empty-${scheme}-${width}`);
    await page.getByLabel("Dein Auftrag").fill("Hilf mir, mit dem Laufen anzufangen");
    await start.click();
    // Gemini with an own key may cost money, so every task asks before anything is sent.
    const ask = page.getByRole("region", { name: /starten\?$/ });
    await expect(ask).toContainText("bis zu 16 Anfragen");
    expect(work.requests).toHaveLength(0);
    await fits(page);
    await shot(page, `agent-start-${scheme}-${width}`);
    // Somebody who writes on has not said yes to the longer task.
    await page.getByLabel("Dein Auftrag").press("End");
    await page.getByLabel("Dein Auftrag").pressSequentially(".");
    await expect(ask).toHaveCount(0);
    await start.click();

    work.hold(3);
    await ask.getByRole("button", { name: "Ja, starten" }).click();
    const now = page.getByRole("region", { name: "Mira arbeitet" });
    await expect(page.getByRole("button", { name: "Anhalten" })).toBeInViewport();
    // Only an empty chat has a picture behind it.
    await expect(page.locator(".alo-horizon")).toHaveCount(0);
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
    await expect(start).toHaveCount(0);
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
    // The consent was for one task only, and what was written meanwhile is still there.
    await expect(page.getByLabel("Nächster Auftrag")).toHaveValue("Danach das Dehnen");
    const sent = work.requests.length;
    await start.click();
    await expect(ask).toBeVisible();
    expect(work.requests).toHaveLength(sent);
    expect(work.requests.every(({ purpose }) => purpose === "agent")).toBe(true);
  });

test("a task can be stopped, kept and used again", async ({ member: page }) => {
  const work = await answerWork(page, [{ text: "zu spät" }]);
  await open(page, "/mira-agent");
  await connectMira(page);
  const task = page.getByLabel("Dein Auftrag");
  await task.fill("Fasse mir die Woche zusammen");
  const saved = async () => {
    await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
    await page.getByRole("button", { name: "Gemerkte Aufträge" }).click();
  };
  await saved();
  await page.getByRole("button", { name: "Diesen Auftrag merken" }).click();
  await page.getByLabel("Wie oft: Fasse mir die Woche zusammen").selectOption("day");
  await expect(page.getByText("Heute dran")).toBeVisible();
  await fits(page);
  await shot(page, "agent-saved");
  await page.keyboard.press("Escape");
  await task.fill("");
  // The empty chat says that it is due today; that is the way back to it.
  await page.getByRole("button", { name: "Ein gemerkter Auftrag ist heute dran" }).click();
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(task).toHaveValue("Fasse mir die Woche zusammen");
  await expect(page.getByText(/heute dran/i)).toHaveCount(0);
  // Nothing was sent by keeping or taking it over.
  expect(work.requests).toHaveLength(0);

  work.hold();
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  await page.getByRole("button", { name: "Ja, starten" }).click();
  await page.getByRole("button", { name: "Anhalten" }).click();
  await expect(page.getByText("Angehalten.").first()).toBeVisible();
  work.go();
  await expect(page.getByRole("button", { name: "Auftrag starten" })).toBeVisible();
  await expect(page.getByText("zu spät")).toHaveCount(0);
  await page.getByRole("button", { name: "Neu anfangen" }).click();
  await expect(page.getByRole("heading", { name: "Was soll ich erledigen?" })).toBeVisible();
});

test("without a model the agent shows the way to one", async ({ member: page }) => {
  await open(page, "/mira-agent");
  await expect(page.getByRole("link", { name: "KI-Zugang einrichten" })).toBeVisible();
  await page.getByLabel("Dein Auftrag").fill("Etwas");
  await expect(page.getByRole("button", { name: "Auftrag starten" })).toBeDisabled();
});

test("what the agent may see is set in Mira's settings and holds in the chat", async ({
  member: page,
}) => {
  await open(page, "/mira-agent");
  await connectMira(page);
  await expect(page.getByText(/geht über Alo an Google/)).not.toContainText("Alo-Daten");
  await page.getByLabel("Dein Auftrag").fill("Plane meine Woche");
  await page.getByRole("link", { name: "Einstellungen vom Agent öffnen" }).click();
  // The window is open already, nobody has to look for it.
  const data = page.getByRole("switch", { name: /^Alo-Daten/ });
  await expect(data).not.toBeChecked();
  await data.check();
  await expect(
    page
      .getByRole("dialog", { name: "Agent" })
      .getByText("Darf ins Internet und in deine Alo-Daten sehen"),
  ).toBeVisible();
  await page.getByLabel("Höchstens so viele Anfragen je Auftrag").selectOption("8");
  await fits(page);
  await shot(page, "agent-settings");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Zurück zum Agent" }).click();
  await expect(page.getByText(/geht über Alo an Google/)).toContainText("Alo-Daten");
  // What was already written is still in the field.
  await expect(page.getByLabel("Dein Auftrag")).toHaveValue("Plane meine Woche");
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  await expect(page.getByRole("region", { name: /starten\?$/ })).toContainText("bis zu 8 Anfragen");
});

test("a click beside the dock never reaches what is hidden behind it", async ({ member: page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  for (const path of ["/tools", "/training"]) {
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
