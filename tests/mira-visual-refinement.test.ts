import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MiraSpark } from "../src/components/mira/MiraSpark.tsx";
import { MiraMark } from "../src/components/mira/MiraMark.tsx";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const page = read("components/mira/SuperAiPage.tsx");
const css = read("ai-reference.css");
const chatDesign = read("mira-chat-design.css");
const miraChat = read("components/mira/mira-chat.css");
const turn = read("components/mira/MiraTurn.tsx");
const miraSketchDesign = read("mira-pr52-design.css");
const responsive = read("ai-responsive.css");
const replyActions = read("components/mira/MiraAnswerActions.tsx");

test("Mira uses the exact Dock face and spark, with unique gradients and masks", () => {
  const markup = renderToStaticMarkup(
    createElement("div", null, createElement(MiraMark), createElement(MiraSpark)),
  );
  assert.equal((markup.match(/aria-hidden="true"/g) ?? []).length, 2);
  assert.equal((markup.match(/data-mira-dock-mark="true"/g) ?? []).length, 2);
  assert.equal((markup.match(/<rect /g) ?? []).length, 4);
  const ids = [...markup.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1]);
  const masks = [...markup.matchAll(/<mask id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, 2);
  assert.equal(new Set(masks).size, 2);
  assert.equal((markup.match(/M11\.8 3\.6c6\.1 0 8\.9 2\.6/g) ?? []).length, 2);
  assert.match(read("styles.css"), /@import "\.\/components\/mira\/mira-mark\.css"/);
  assert.match(read("components/mira/mira-mark.css"), /light-dark\(/);
  assert.doesNotMatch(markup, /#78e6de|#a3e8c2|#e9ed9b|gemini|google|<script|<image/i);
});

test("Mira takes its colors from the chosen look and day or night, not from a fixed palette", () => {
  assert.doesNotMatch(css, /data-theme="glacier"/);
  assert.doesNotMatch(css, /color-scheme:/);
  assert.doesNotMatch(css, /html\[data-design-style="performance"\] main\.sport-ai-page\s*\{/);
  const shell = read("routes/_authenticated/route.tsx");
  assert.match(shell, /alo-no-global-header/);
  assert.doesNotMatch(shell, /SportAppHeader/);
  assert.match(page, /sport-ai-page/);
});

test("three concise starter tasks only prepare an editable draft", () => {
  const start = page.indexOf("function MiraStarterSuggestions");
  const starters = page.slice(start, page.indexOf("export function SuperAiPage", start));
  for (const id of ["ideas", "draft", "explain"]) assert.ok(starters.includes(`id: "${id}"`));
  for (const icon of ["Lightbulb", "PenLine", "BookOpen"]) assert.ok(starters.includes(icon));
  assert.match(starters, /onClick=\{\(\) => setInput\(tool.prompt\)\}/);
  assert.doesNotMatch(starters, /submit\(|send\(|runMiraPowerAction\(/);
  assert.match(css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(min-width: 768px\)/);
});

test("non-reference Mira keeps Home as an in-flow action before the composer", () => {
  assert.doesNotMatch(page, /sport-ai-compact-heading|sport-ai-chat-actions/);
  const stage = page.indexOf('className="sport-chat-stage');
  const home = page.indexOf('className="mira-chat-home-action"');
  const composer = page.indexOf("className={`sport-chat-composer", home);
  assert.ok(stage >= 0 && home > stage, "Home should follow the conversation stage");
  assert.ok(composer > home, "Home should appear before, not over, the composer");
  assert.match(page.slice(home, page.indexOf("</Link>", home)), /Zur Alo-Startseite/);
  const homeRow = css.slice(
    css.indexOf(".mira-chat-bottom-row {"),
    css.indexOf("}", css.indexOf(".mira-chat-bottom-row {")),
  );
  assert.match(homeRow, /flex: 0 0 auto/);
  assert.doesNotMatch(homeRow, /position:\s*(fixed|sticky|absolute)/);
});

test("empty welcome does not replace saved conversation messages", () => {
  const stage = page.slice(page.indexOf('className="sport-chat-stage'));
  assert.match(
    stage,
    /messages\.length === 0 &&\s*!activePendingUserMessage && \([\s\S]*?<div className="mira-chat-welcome/,
  );
  assert.match(page, /displayMessages\.map\(\(m, i\) => \(/);
  assert.doesNotMatch(page, /useState<Msg\[\]>\(\(\) => loadSessions\(\)\[0\]/);
});

test("Mira conversation stages stay frameless while keeping scrolling and user bubbles", () => {
  const classicStage = page.match(/className="(alo-classic-mira-messages[^"]*)"/)?.[1] ?? "";
  const sportStage = page.match(/className="(sport-chat-stage[^"]*)"/)?.[1] ?? "";
  const classicStageCss =
    miraSketchDesign.match(
      /\.alo-mira-sketch-page\s+\.alo-classic-mira-messages\s*\{([^}]*)\}/,
    )?.[1] ?? "";
  assert.ok(classicStage, "classic messages stage should remain present");
  assert.ok(sportStage, "sport messages stage should remain present");
  assert.ok(classicStageCss, "classic messages CSS should remain present");
  for (const stageClasses of [classicStage, sportStage]) {
    assert.doesNotMatch(
      stageClasses,
      /\b(?:border(?:-[^\s]+)?|rounded-[^\s]+|bg-card[^\s]*|shadow-[^\s]+|backdrop-blur)\b/,
    );
    assert.match(stageClasses, /\boverflow-y-auto\b/);
  }
  for (const style of [
    /border-radius:\s*0\s*!important;/,
    /background:\s*transparent\s*!important;/,
    /box-shadow:\s*none\s*!important;/,
    /backdrop-filter:\s*none\s*!important;/,
  ])
    assert.match(classicStageCss, style);
  const reducedTransparency = responsive.slice(
    responsive.indexOf("@media (prefers-reduced-transparency: reduce)"),
  );
  assert.doesNotMatch(reducedTransparency, /\.alo-classic-mira-messages/);
  assert.match(turn, /<div className="mi-question">/);
  assert.match(miraChat, /\.mi-question \{[^}]*background: var\(--mi-own\);/);
});

test("Mira's chat start keeps its welcome mark while answers stay unframed", () => {
  const welcomeStart = page.indexOf(
    'className="mira-chat-welcome',
    page.indexOf('className="sport-chat-stage'),
  );
  const messagesStart = page.indexOf("displayMessages.map", welcomeStart);
  const welcome = page.slice(welcomeStart, messagesStart);
  assert.ok(welcomeStart >= 0 && messagesStart > welcomeStart);
  assert.match(welcome, /<MiraMascot\s+variant=/);
  assert.match(welcome, /Was möchtest du heute besprechen\?/);
  assert.match(
    chatDesign,
    /mira-chat-welcome > \.mira-chat-welcome-copy[\s\S]*?display: block !important/,
  );
  assert.match(welcome, /sketchLayout \? \([\s\S]*?<MiraGreeting name=\{profileName\}/);
  assert.match(page, /Wobei kann ich helfen\?/);
  assert.doesNotMatch(welcome, /<MiraStarterSuggestions/);
  assert.match(
    page,
    /className="mira-chat-suggestion"[\s\S]*?onClick=\{\(\) => setInput\(tool\.prompt\)\}/,
  );
  assert.match(chatDesign, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\) !important/);
  assert.match(chatDesign, /\.mira-chat-welcome\s*\{[^}]*flex: 0 0 auto;/s);
  assert.match(
    chatDesign,
    /mira-chat-suggestion:focus-visible\s*\{[^}]*outline: 2px solid var\(--ring\);/s,
  );
  assert.doesNotMatch(welcome, /ai-welcome|ai-starter-card|ai-starter-grid/);
  assert.match(
    chatDesign,
    /@media \(max-width: 767px\)[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\) !important/,
  );
  const replyMarkup = page.slice(
    messagesStart,
    page.indexOf('className="mira-chat-bottom-row"', messagesStart),
  );
  assert.doesNotMatch(
    replyMarkup,
    /mira-chat-answer-mark|mira-chat-answer-bubble|<Mira(?:Spark|Mascot|PetSettings|CompanionPanel)/,
  );
  assert.match(replyMarkup, /<MiraProgressiveAnswer/);
  assert.match(replyMarkup, /<MiraAnswerActions/);
});

test("conversation metadata, privacy, history and favorites remain reachable", () => {
  for (const label of [
    "Gesprächsoptionen & Datenschutz",
    "Anbieter für diese Antwort:",
    "Auswahlregel:",
    "Mira-Datenfreigabe",
    "Gespeicherte Chats durchsuchen",
  ])
    assert.ok((page + replyActions).includes(label));
  const options = page.slice(
    page.indexOf('className="sport-ai-chat-options"'),
    page.indexOf('className="sport-chat-stage'),
  );
  assert.match(options, /aria-label="Favoriten"/);
  assert.match(options, /onClick=\{\(\) => setInput\(favorite\)\}/);
  assert.match(options, /<MiraContextControls/);
  for (const feature of [
    "mira-chat-control-panel",
    "Ansichten & Werkzeuge",
    "Neuer Chat",
    "Mira-Einstellungen",
    "Gesprächsverlauf",
    "Runware · Text & Medien",
    "Vorschau nächste Anfrage",
    "Technische Details",
    "<AloHomeLink",
  ])
    assert.ok(options.includes(feature), `missing chat control: ${feature}`);
});

test("attachment preview, explicit submit, microphone and accessible file limits survive", () => {
  const start = page.indexOf('className="sport-ai-chat-main');
  const chat = page.slice(start, page.indexOf('<aside className="sport-ai-chat-aside', start));
  assert.match(chat, /<MiraAttachmentPreview/);
  assert.match(chat, /<MiraAttachmentPicker/);
  assert.match(chat, /void submit\(\)/);
  assert.match(chat, /aria-label="Deine Frage an Mira"/);
  assert.match(chat, /aria-label="Spracheingabe"/);
  assert.match(chat, /onClick=\{startInlineDictation\}/);
  assert.doesNotMatch(chat, /MiraVoiceChatDialog|handleVoiceChatOpenChange/);
  assert.match(chat, /disabled=\{loading \|\| \(!input.trim\(\) && !attachments.length\)\}/);
  assert.match(chat, /<MiraAttachmentPolicy \/>/);
  const attachmentPolicy = read("components/mira/MiraAttachments.tsx");
  for (const limit of ["4 Anhänge", "3 MB", "1 MB", "128 KB", "10.000", "PDF: Google"])
    assert.ok(attachmentPolicy.includes(limit));
});

test("small-screen chat keeps a non-floating composer, scrollable messages and safe-area padding", () => {
  assert.match(
    css,
    /main\.sport-ai-chat-mode \.sport-chat-composer\s*\{[^}]*position: static;[^}]*flex: 0 0 auto;/,
  );
  assert.match(
    css,
    /\.sport-ai-chat-mode \.sport-chat-stage\s*\{[^}]*flex: 1 1 0;[^}]*overflow-y: auto;/,
  );
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /mira-chat-home-action\s*\{[^}]*min-height: 44px;/s);
  assert.match(css, /mira-chat-bottom-row\s*\{[^}]*flex: 0 0 auto;/s);
  assert.match(css, /@media \(max-width: 767px\)/);
  assert.match(css, /@media \(min-width: 768px\)/);
  const attachments = read("mira-attachments.css");
  assert.match(attachments, /grid-template-columns: 44px minmax\(0, 1fr\) 44px 44px;/);
  assert.match(attachments, /grid-column: 1 \/ -1;/);
  assert.match(attachments, /font-size: 16px;/);
});
