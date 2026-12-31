import { fromJSON, type SerovalJSON } from "seroval";
import { open, problems } from "./checks";
import { connectMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { answerWork } from "./mira-work";

test("Mira uses an isolated browser workspace and shows live tabs and navigation", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const first = "https://de.wikipedia.org/wiki/Test";
  const second = "https://de.wikipedia.org/wiki/Beispiel";
  const reads: string[] = [];
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: { url?: string; expectedUserId?: string };
      });
    if (!sent || !sent.data?.url || !sent.data?.expectedUserId) return route.fallback();
    reads.push(sent.data.url);
    const isFirst = sent.data.url === first;
    await route.fulfill({
      json: {
        result: {
          url: sent.data.url,
          title: isFirst ? "Erste Seite" : "Zweite Seite",
          text: isFirst ? "Öffentlicher Text" : "Mira hat einen Link verfolgt.",
          links: isFirst ? [{ href: second, text: "Beispiel" }] : [],
        },
        context: {},
      },
    });
  });
  const work = await answerWork(page, [
    { tool: "mira_browser", args: { action: "open", target: first } },
    { tool: "mira_browser", args: { action: "follow", target: "p1-l1" } },
    { tool: "mira_browser", args: { action: "back", target: "" } },
    { text: "Zwei öffentliche Seiten geprüft." },
  ]);
  await open(page, "/mira-agent");
  await connectMira(page);
  await page.getByLabel("Dein Auftrag").fill(`Lies ${first} und folge dem Beispiel-Link.`);
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  work.hold(2);
  await page.getByRole("button", { name: "Ja, starten" }).click();
  const browser = page.getByRole("region", { name: "Miras Browser" });
  await expect(browser).toContainText("Zweite Seite");
  await expect(browser).toContainText("1 Tab · 2 Abrufe");
  work.go();
  await expect(page.getByRole("region", { name: "Ergebnis" })).toContainText(
    "Zwei öffentliche Seiten geprüft.",
  );
  await expect(browser).toContainText("Erste Seite");
  await browser.getByText("Bisherige Navigation").click();
  await expect(browser).toContainText("Browser-Link: Zweite Seite");
  await expect(browser).toContainText("Browser zurück: Erste Seite");
  expect(reads).toEqual([first, second]);
  expect(await problems(page)).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});
