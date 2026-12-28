import type { Page } from "@playwright/test";
import { connectMira, fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const dock = (page: Page) => page.getByRole("navigation", { name: "Alo-Dock" });
const openPlayground = async (page: Page) => {
  await page.goto("/ai");
  await page.getByRole("button", { name: "Playground", exact: true }).click();
  const playground = page.getByRole("dialog", { name: "Playground" });
  await expect(playground).toBeVisible();
  return playground;
};

test("the dock changes pages without loading the app again", async ({ member: page }) => {
  await page.goto("/ai");
  await expect(dock(page)).toBeVisible();
  await page.evaluate(() => Object.assign(window, { stillTheSameApp: true }));
  for (const [name, path] of [
    ["Nexus", "/chat"],
    ["Einstellungen", "/profile"],
    ["App-Bibliothek", "/areas"],
    ["Mira", "/ai"],
  ]) {
    await dock(page).getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(dock(page).locator('[aria-current="page"]')).toHaveAccessibleName(name);
  }
  expect(await page.evaluate(() => "stillTheSameApp" in window)).toBe(true);
});

test("a template becomes a playable game in the playground without any AI access", async ({
  member: page,
}) => {
  const playground = await openPlayground(page);
  await playground.getByRole("button", { name: /Wissensduell/ }).click();
  await expect(playground.getByText("Frage 1 von 5")).toBeVisible();
  await playground.getByRole("button", { name: "56", exact: true }).click();
  await expect(playground.getByText("1 Punkt", { exact: true })).toBeVisible();

  // Installing always asks first.
  await playground.getByRole("button", { name: /^Installieren/ }).click();
  await expect(playground.getByText("„Wissensduell“ installieren?")).toBeVisible();
  await playground.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(playground.getByText("„Wissensduell“ installieren?")).toBeHidden();

  await playground.getByRole("button", { name: "Playground schließen" }).click();
  await expect(playground).toBeHidden();
  await expect(page).toHaveURL(/\/ai$/);
  await expect(page.getByText("Persönliche Vorschau")).toBeVisible();
});

test("the playground asks for AI access before it takes an own idea", async ({ member: page }) => {
  const playground = await openPlayground(page);
  await playground.getByRole("textbox").fill("Eine Packliste für den Urlaub");
  await expect(playground.getByRole("button", { name: "KI-Zugang einrichten" })).toBeVisible();
  await expect(playground.getByRole("button", { name: "Mit Mira bauen" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(playground).toBeHidden();
});

/** What a model really sends: a friendly frame, one text too long and one broken question. */
const quizAnswer = `Hier ist dein Quiz:\n${JSON.stringify({
  schemaVersion: 2,
  name: "Dortmund-Quiz",
  description: "Wie gut kennst du Dortmund?",
  icon: "game",
  version: "1.0",
  blocks: [],
  game: {
    type: "quiz",
    title: "Dortmund-Quiz",
    instructions: "Tippe auf die richtige Antwort.",
    questions: [
      ["Welcher See liegt in Hörde?", ["Phoenix-See", "Bodensee", "Müritz"], 0],
      ["Kaputte Frage", ["Ja", "Ja"], 0],
      ["Wie heißt der Fernsehturm?", ["Olympiaturm", "Florianturm"], 1],
      ["Welche Zeche ist ein Museum?", ["Zeche Zollern", "Zeche Null"], 0],
    ].map(([prompt, choices, correctIndex]) => ({
      prompt,
      choices,
      correctIndex,
      explanation: "Das weiß in Dortmund jedes Kind. ".repeat(9),
    })),
    completionMessage: "Glück auf!",
  },
})}\nViel Spaß!`;

test("an own idea becomes a playable game, and a failed try says what happened", async ({
  member: page,
}) => {
  let ready = false;
  const requests = await fillMira(page, () => {
    if (ready) return quizAnswer;
    throw new Error("Das Google-Gemini-Anfragelimit oder Kontingent ist erreicht.");
  });
  await page.goto("/ai");
  await expect(page.getByRole("button", { name: "Playground", exact: true })).toBeVisible();
  await connectMira(page);
  await page.getByRole("button", { name: "Playground", exact: true }).click();
  const playground = page.getByRole("dialog", { name: "Playground" });
  await playground.getByRole("button", { name: "Spiel", exact: true }).click();
  const idea = playground.getByRole("textbox", { name: "Deine Idee" });
  await idea.fill("Ein Quiz über Dortmund\nmit drei Fragen");
  const build = playground.getByRole("button", { name: "Mit Mira bauen" });

  await build.click();
  await expect(playground.getByRole("alert")).toContainText("Kontingent ist erreicht");
  await expect(playground.getByRole("alert")).toContainText("Dein Text bleibt erhalten");
  await expect(idea).toHaveValue("Ein Quiz über Dortmund\nmit drei Fragen");

  ready = true;
  await build.click();
  await expect(playground.getByText("Frage 1 von 3")).toBeVisible();
  await playground.getByRole("button", { name: "Phoenix-See", exact: true }).click();
  await expect(playground.getByText("1 Punkt", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(2);
});
