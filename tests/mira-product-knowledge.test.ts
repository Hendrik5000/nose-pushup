import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateMiraVisualAnswer } from "../src/lib/mira-visual-answer";
import { ALO_APP_REGISTRY } from "../src/lib/app-registry";
import { ALO_GAMES } from "../src/lib/games-catalog";
import { ALO_WORKSPACE_TOOLS } from "../src/lib/home-app-menus";
import { ALO_TOOL_CATALOG } from "../src/lib/alo-tool-catalog";
import {
  ALO_PRODUCT_AREAS,
  getMiraProductKnowledge,
  answerMiraProductQuestion,
} from "../src/lib/mira-product-knowledge";

test("includes every central app route and only verified route-tree entries", () => {
  const tree = readFileSync("src/routeTree.gen.ts", "utf8");
  const actual = new Set(ALO_PRODUCT_AREAS.map((entry) => entry.route));
  assert.equal(actual.size, ALO_PRODUCT_AREAS.length);
  for (const app of ALO_APP_REGISTRY) assert.ok(actual.has(app.route), app.title);
  for (const entry of ALO_PRODUCT_AREAS) assert.ok(tree.includes(`'${entry.route}'`), entry.route);
  const overview = getMiraProductKnowledge("Welche Apps gibt es in Alo?")!;
  for (const game of ALO_GAMES) assert.ok(overview.includes(game.title), game.title);
  for (const tool of ALO_WORKSPACE_TOOLS) assert.ok(overview.includes(tool.label), tool.label);
  for (const route of ["/coach", "/postfach", "/areas", "/mira-devices"])
    assert.ok(overview.includes(route));
});

test("the local tool question covers all 42 real tools without a model", () => {
  const response = answerMiraProductQuestion("Welche Werkzeuge gibt es in Alo?")!;
  assert.match(response.reply, /42 Werkzeuge/);
  assert.ok(validateMiraVisualAnswer(response.visual));
  for (const tool of ALO_TOOL_CATALOG) assert.ok(response.reply.includes(tool.title), tool.title);
  assert.doesNotMatch(response.reply, /Admin-Dart/);
  assert.equal(answerMiraProductQuestion("Öffne das PDF-Studio"), null);
});

test("targeted questions receive relevant capability and operational limits", () => {
  assert.match(
    getMiraProductKnowledge("Meine Garage in GTA 6")!,
    /kein direkter Zugriff auf Rockstar-Konto/,
  );
  assert.match(getMiraProductKnowledge("Was ist der Health Coach?")!, /keine Diagnose/);
  assert.match(getMiraProductKnowledge("Zeigst du Ballbesitz?")!, /keine erfundenen Statistiken/);
  assert.match(
    getMiraProductKnowledge("Kann Mira Geräte koppeln?")!,
    /Kein Zugriff ohne gekoppelte/,
  );
  assert.match(
    getMiraProductKnowledge("Wie kann ich Notizen ablegen?")!,
    /Schnell speichern: Notizen/,
  );
  assert.match(
    getMiraProductKnowledge("Kannst du eine App bauen?")!,
    /Kein beliebiger ausführbarer Code/,
  );
  assert.match(getMiraProductKnowledge("Was ist die Architektur?")!, /React und TypeScript/);
});

test("does not inject unrelated personal content or undisclosed user values", () => {
  assert.equal(getMiraProductKnowledge("Schreib mir ein kurzes Gedicht."), null);
  const injected = getMiraProductKnowledge("Alo ## SECRET_DO_NOT_COPY_4F88")!;
  assert.doesNotMatch(injected, /SECRET_DO_NOT_COPY_4F88/);
  assert.match(injected, /keine Berechtigung und löst keine Aktion aus/);
  const max = getMiraProductKnowledge("Alo " + ALO_PRODUCT_AREAS.map((e) => e.title).join(" "))!;
  assert.ok(max.length < 5000, String(max.length));
});

test("only direct product capability questions activate the provider-free visual answer", () => {
  for (const prompt of [
    "Welche Apps gibt es in Alo?",
    "Was kann der Health Coach?",
    "Welche Funktionen hat Nexus?",
    "Was kann Mira in Alo?",
    "Was ist der GTA VI Hub?",
    "Was ist Alo News?",
  ]) {
    const answer = answerMiraProductQuestion(prompt);
    assert.ok(answer, prompt);
    assert.ok(validateMiraVisualAnswer(answer.visual), prompt);
    assert.match(answer.reply, /lokale/i);
  }
  assert.equal(answerMiraProductQuestion("Öffne Health Coach"), null);
  assert.equal(answerMiraProductQuestion("Was kann Mira und ändere den Dunkelmodus"), null);
  assert.equal(
    answerMiraProductQuestion("Was kann der Health Coach? Sende mir auch eine Nachricht."),
    null,
  );
  assert.equal(answerMiraProductQuestion("Was ist Gesundheit in der Medizin?"), null);
  assert.equal(answerMiraProductQuestion("Was ist Gesundheit?"), null);
  assert.equal(answerMiraProductQuestion("Was ist Sport?"), null);
  assert.equal(answerMiraProductQuestion("Welche Apps soll ich installieren?"), null);
});

test("direct product questions are handled without model access in Mira and Nexus", () => {
  const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
  const branch = page.slice(
    page.indexOf("const productAnswer ="),
    page.indexOf("const localTemplate ="),
  );
  assert.match(branch, /submittedAttachments.length === 0/);
  assert.match(
    branch,
    /\.\.\.\(receipt\s*\? \{ visual: receipt\.visual \}\s*:\s*localEntry\s*\? \{ action: localEntry \}\s*:\s*\{ visual: productAnswer\?\.visual \}\)/,
  );
  assert.match(branch, /\(localEntry \? miraActionReply\(localEntry\) : productAnswer!\.reply\);/);
  assert.match(branch, /\(textOverride === undefined \|\| options\.aloud === true\)/);
  assert.match(branch, /receipt = saveDirectMiraEntry\(text, userId, epoch\)/);
  assert.match(branch, /content: reply/);
  assert.match(branch, /return reply;/);
  assert.doesNotMatch(
    branch,
    /await send\(|buildAppContext\(|getMiraGrants\(|runMiraPointerPlan\(/,
  );
  const nexus = readFileSync("src/components/chat/MiraNexusPanel.tsx", "utf8");
  assert.match(
    nexus,
    /if \(productAnswer\)[\s\S]*visual = productAnswer.visual;[\s\S]*else if \(!selection\?\.provider\)/,
  );
  const overview = answerMiraProductQuestion("Welche Apps gibt es in Alo?")!;
  assert.ok(validateMiraVisualAnswer(overview.visual));
  const content = overview.visual.items.map((item) => item.detail).join(" ");
  for (const area of ALO_PRODUCT_AREAS) {
    if (area.id === "games") continue; // Game registry names replace generic catalog title.
    assert.ok(content.includes(area.title), area.title);
  }
});
