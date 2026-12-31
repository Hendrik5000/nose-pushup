import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { preparePrivateGameMenuDocument } from "../../src/lib/private-game-menu-bridge";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { giveVoices } from "./voices";

const shot = async (page: Page, name: string) => {
  if (process.env.ALO_SHOTS)
    await page.screenshot({ path: `${process.env.ALO_SHOTS}/${name}.png` });
};
const sizes = [
  [320, 568, "dark"],
  [390, 844, "light"],
  [1280, 800, "dark"],
] as const;

for (const [width, height, scheme] of sizes) {
  const look = async (page: Page) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width, height });
  };

  test(`a game of chess goes on from the island (${width}px)`, async ({ member: page }) => {
    test.slow();
    await look(page);
    const board = preparePrivateGameMenuDocument(
      "chess",
      readFileSync("private-game-preview/chess.html", "utf8"),
    );
    await page.route("**/_serverFn/**", (route) =>
      (route.request().postData() ?? "").includes("chess")
        ? route.fulfill({ json: { result: board, context: {} } })
        : route.fallback(),
    );
    await page.goto("/games?game=chess");
    const game = page.locator("iframe").contentFrame();
    const square = (name: string) => game.locator(`.sq[aria-label^="${name}"]`);
    await game.locator("details:has(#opponent)").locator("summary").click();
    await game.locator("#opponent").selectOption("mira");
    await square("e2").click();
    await square("e4").click();
    await expect(game.locator("#move-count")).toHaveText("2 Halbzüge");
    const history = await game.locator("#history").textContent();

    await open(page, "/dashboard");
    const island = page.locator(".alo-island button");
    await expect(island).toContainText("Schach gegen Mira");
    await expect(island).toContainText("Du bist am Zug");
    expect(await problems(page)).toEqual([]);
    await shot(page, `chess-${width}`);
    await island.click();
    await page
      .getByRole("dialog", { name: "Läuft gerade" })
      .getByRole("button", { name: /Schach gegen Mira/ })
      .click();
    await expect(page).toHaveURL(/\/games\?game=chess/);
    await expect(game.locator("#history")).toHaveText(history!);
    await expect(game.locator("#opponent")).toHaveValue("mira");
    await expect(square("e4")).toHaveAttribute("aria-label", /weiß Bauer/);
  });

  test(`Mira listens on while something else is open (${width}px)`, async ({ member: page }) => {
    test.slow();
    await look(page);
    const answers = ["Morgen wird es mild.", "Am Vormittag ist es trocken."];
    const asked: string[] = [];
    await fillMira(page, async (request) => {
      asked.push(request.messages.map((message) => message.content).join(" | "));
      return answers[asked.length - 1];
    });
    const mira = await giveVoices(page);
    await open(page, "/ai");
    await connectMira(page);
    await page.getByRole("button", { name: "Sprachgespräch mit Mira starten" }).click();
    const view = page.getByRole("dialog", { name: "Sprachgespräch mit Mira" });
    await expect(view).toContainText("Ich höre zu");
    await mira.say("Wie wird das Wetter morgen?", true);
    await expect(view).toContainText("Mira spricht");
    await mira.finish();
    await view.getByRole("button", { name: "Gespräch verkleinern und weiter sprechen" }).click();
    await expect(view).toHaveCount(0);
    const island = page.locator(".alo-island button").first();
    await expect(island).toContainText("Mikrofon ist an");
    expect(await problems(page)).toEqual([]);
    await shot(page, `voice-chat-${width}`);

    // Another page inside of Alo: she still hears the question and knows the one before.
    await page.evaluate(() => {
      history.pushState({}, "", "/games");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Spiele|Games/);
    await expect(island).toContainText("Mikrofon ist an");
    await mira.say("Und wann ist es trocken?", true);
    await expect(island).toContainText("Mira spricht");
    expect(asked[1]).toContain("Wie wird das Wetter morgen?");
    expect(asked[1]).toContain("Morgen wird es mild.");
    expect((await mira.spoken()).join(" ")).toContain("Am Vormittag");
    expect(await problems(page)).toEqual([]);
    await shot(page, `voice-away-${width}`);
    await mira.finish();
    await expect(island).toContainText("Mikrofon ist an");

    await island.click();
    await expect(view).toContainText("Am Vormittag ist es trocken.");
    await expect(page.locator(".alo-island")).toHaveCount(0);
    await view.getByRole("button", { name: "Zum Mira-Chat zurückkehren" }).click();
    await expect(page.getByText("Und wann ist es trocken?").last()).toBeVisible();
    await expect(page.getByText("Am Vormittag ist es trocken.").last()).toBeVisible();
  });

  test(`friends fight a boss together (${width}px)`, async ({ member: page }) => {
    const { hitCode } = await import("../../src/lib/boss");
    (await fillAccount(page)).postfach_items = [];
    await look(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async ({ text }: { text: string }) =>
          void Object.assign(window, {
            sent: [...((window as { sent?: string[] }).sent ?? []), text],
          }),
      });
    });
    await open(page, "/tools?tool=boss");
    const tool = page.getByRole("dialog", { name: "Boss-Kampf" });
    const paste = async (text: string) => {
      await tool.getByLabel("Nachricht von einem Freund einfügen").fill(text);
      await tool.getByRole("button", { name: "Übernehmen" }).click();
    };
    const mia = { boss: "sofa", team: "aaaaaa", by: "miamia", who: "Mia", damage: 20 } as const;
    await paste("Hallo");
    await expect(tool.getByText("stecken keine Treffer")).toBeVisible();
    await paste(`Kämpf mit: ${hitCode(mia)}`);
    const life = tool.getByRole("progressbar", { name: "Leben von Sofa-Schleim" });
    await expect(life).toHaveAttribute("aria-valuenow", "40");
    await expect(
      tool.getByText("Mia kämpft mit dir. Deine Treffer zählen ab jetzt."),
    ).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await tool.getByRole("heading", { name: "Gemeinsam kämpfen" }).scrollIntoViewIfNeeded();
    await shot(page, `boss-team-${width}-${scheme}`);

    await tool.getByRole("button", { name: "Neuen Stand schicken" }).click();
    await expect
      .poll(() => page.evaluate(() => (window as { sent?: string[] }).sent?.[0] ?? ""))
      .toMatch(/ALOB-sofa-aaaaaa-[0-9a-z]{6}-0-/);
    await tool.getByText("Wer mitkämpft").click();
    await tool.getByRole("button", { name: "Treffer von Mia löschen" }).click();
    await expect(life).toHaveAttribute("aria-valuenow", "60");
    await paste(hitCode({ ...mia, damage: 70 }));
    await expect(tool.getByText("Besiegt", { exact: true })).toBeVisible();
    expect(await problems(page)).toEqual([]);
  });
}

test("the microphone can be ended on the island itself", async ({ member: page }) => {
  await fillMira(page, async () => "Gern.");
  await giveVoices(page);
  await open(page, "/ai");
  await connectMira(page);
  await page.getByRole("button", { name: "Sprachgespräch mit Mira starten" }).click();
  await page.getByRole("button", { name: "Gespräch verkleinern und weiter sprechen" }).click();
  await page.getByRole("button", { name: "Gespräch mit Mira beenden" }).click();
  await expect(page.locator(".alo-island")).toHaveCount(0);
});
