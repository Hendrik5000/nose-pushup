import { open } from "./checks";
import { connectMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { answerWork } from "./mira-work";

test("Mira really uses local tools and its own task workspace, then discards it on reset", async ({
  member: page,
}) => {
  const work = await answerWork(page, [
    { tool: "calculate_with_alo", args: { input: "Berechne 17 * 24" } },
    { tool: "use_alo_tool", args: { operation: "plates", parameters: '{"target":100,"bar":20}' } },
    { tool: "computer", args: { operation: "mkdir", path: "projekt" } },
    {
      tool: "computer",
      args: { operation: "write", path: "projekt/draft.txt", text: "Miras eigener Text: 408." },
    },
    {
      tool: "computer",
      args: { operation: "rename", path: "projekt/draft.txt", to: "projekt/notiz.txt" },
    },
    { tool: "computer", args: { operation: "read", path: "projekt/notiz.txt" } },
    { text: "Die Berechnung und die Textdatei sind fertig." },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  // The fake Gemini key is deliberately memory-only: connect after the last document load.
  await open(page, "/mira-agent");
  await connectMira(page);
  await page.getByLabel("Dein Auftrag").fill("Berechne und speichere eine Textdatei");
  const start = page.getByRole("button", { name: "Auftrag starten" });
  await expect(start).toBeEnabled();
  await start.click();
  expect(work.requests).toHaveLength(0);
  await page.getByRole("button", { name: "Ja, starten" }).click();
  await expect(page.getByRole("region", { name: "Ergebnis" })).toContainText(
    "Die Berechnung und die Textdatei sind fertig.",
  );
  expect(work.requests.length).toBeGreaterThanOrEqual(7);
  const actualOutputs = JSON.parse(work.requests.at(-1)!.conversation)
    .filter((message: { role: string }) => message.role === "tool")
    .map((message: { content: string }) => message.content)
    .join("\n");
  expect(actualOutputs).toContain("408");
  expect(actualOutputs).toContain("25 + 15 kg");
  expect(actualOutputs).toContain("Miras eigener Text: 408.");
  await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
  await page.getByRole("button", { name: "Arbeitscomputer" }).click();
  const computer = page.getByRole("dialog", { name: "Miras Arbeitscomputer" });
  await expect(computer).toContainText("Auftrag beendet");
  await computer.getByRole("button", { name: "/workspace/projekt/notiz.txt" }).click();
  await expect(computer.getByText("Miras eigener Text: 408.", { exact: true })).toBeVisible();
  await expect(computer.getByRole("button", { name: "Als Text speichern" })).toBeVisible();
  await expect(computer.getByText("mkdir /workspace/projekt", { exact: true })).toBeVisible();
  await computer.getByRole("button", { name: "Schließen" }).click();
  await page.getByRole("button", { name: "Neu anfangen" }).click();
  await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
  await page.getByRole("button", { name: "Arbeitscomputer" }).click();
  await expect(
    computer.getByText("Mira hat noch keinen Arbeitsauftrag im Computer."),
  ).toBeVisible();
});

test("Mira can research before its computer but never forwards workspace text to web tools", async ({
  member: page,
}) => {
  const network: string[] = [];
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://s.jina.ai/**", (route) => {
    network.push(route.request().url());
    return route.fulfill({
      headers: cors,
      body: "Title: Öffentlich\nURL Source: https://example.test/page\nDescription: Quelle\n",
    });
  });
  await page.route("https://r.jina.ai/**", (route) => {
    network.push(route.request().url());
    return route.fulfill({ headers: cors, body: "Öffentlicher Seitentext" });
  });
  const work = await answerWork(page, [
    { tool: "search_web", args: { query: "öffentlicher Test" } },
    {
      tool: "computer",
      args: { operation: "write", path: "draft.txt", text: "Nur im Arbeitsbereich" },
    },
    { tool: "search_web", args: { query: "Nur im Arbeitsbereich" } },
    { tool: "read_page", args: { url: "https://example.test/page" } },
    { tool: "mira_browser", args: { action: "open", target: "https://example.test/page" } },
    { tool: "computer", args: { operation: "read", path: "draft.txt" } },
    { text: "Recherche und lokale Arbeit abgeschlossen." },
  ]);
  // The fake Gemini key is deliberately memory-only: connect after the last document load.
  await open(page, "/mira-agent");
  await connectMira(page);
  await page.getByLabel("Dein Auftrag").fill("Recherchiere zuerst und bearbeite dann eine Datei");
  const start = page.getByRole("button", { name: "Auftrag starten" });
  await expect(start).toBeEnabled();
  await start.click();
  expect(work.requests).toHaveLength(0);
  await page.getByRole("button", { name: "Ja, starten" }).click();
  await expect(page.getByRole("region", { name: "Ergebnis" })).toContainText(
    "Recherche und lokale Arbeit abgeschlossen.",
  );
  expect(network).toHaveLength(1);
  expect(decodeURIComponent(network[0])).toContain("öffentlicher Test");
  const actualOutputs: string[] = JSON.parse(work.requests.at(-1)!.conversation)
    .filter((message: { role: string }) => message.role === "tool")
    .map((message: { content: string }) => message.content);
  expect(actualOutputs).toHaveLength(6);
  expect(actualOutputs[0]).toContain("https://example.test/page");
  expect(actualOutputs[1]).toContain("Geschrieben:");
  for (const blocked of actualOutputs.slice(2, 5))
    expect(blocked).toContain("Internet für diesen Auftrag gesperrt");
  expect(actualOutputs[5]).toContain("Nur im Arbeitsbereich");
});
