import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const page = read("components/mira/SuperAiPage.tsx");
const chatDesign = read("mira-chat-design.css");
const miraChat = read("components/mira/mira-chat.css");
const answerActions = read("components/mira/MiraAnswerActions.tsx");
const turn =
  /<MiraTurn\s+key=\{i\}\s+kind=\{m\.role === "user" \? "question" : "answer"\}\s+latest=\{i === displayMessages\.length - 1\}\s+revealing=\{isFreshAssistantReply\(m, i\)\}\s+wide=\{Boolean\(m\.visual \|\| m\.marketplaceManifest\)\}/;

test("assistant answers flow without a frame or Mira mark in both chat layouts", () => {
  const classicStart = page.indexOf('className="alo-classic-mira-messages');
  const classicMessagesStart = page.indexOf("{displayMessages.map((m, i) => (", classicStart);
  const classicEnd = page.indexOf(
    "{loading && <MiraGeneratingIndicator label={marketplaceProgress ?? undefined} />}",
    classicMessagesStart,
  );
  const classicWelcome = page.slice(classicStart, classicMessagesStart);
  const classic = page.slice(classicMessagesStart, classicEnd);
  assert.ok(
    classicStart >= 0 && classicMessagesStart > classicStart && classicEnd > classicMessagesStart,
  );
  assert.match(classicWelcome, /<MiraMascot\s+variant=/);
  assert.doesNotMatch(
    classic,
    /mira-chat-answer-mark|mira-chat-answer-bubble|<Mira(?:Spark|Mascot|PetSettings|CompanionPanel)/,
  );
  assert.match(classic, turn);

  const stageStart = page.indexOf('className="sport-chat-stage');
  const welcomeStart = page.indexOf('className="mira-chat-welcome', stageStart);
  const messagesStart = page.indexOf("{displayMessages.map((m, i) => (", welcomeStart);
  const bottomRowStart = page.indexOf('className="mira-chat-bottom-row"', messagesStart);
  const welcome = page.slice(welcomeStart, messagesStart);
  const replies = page.slice(messagesStart, bottomRowStart);
  assert.ok(stageStart >= 0 && welcomeStart > stageStart && messagesStart > welcomeStart);
  assert.match(welcome, /<MiraMascot\s+variant=/);
  assert.doesNotMatch(
    replies,
    /mira-chat-answer-mark|mira-chat-answer-bubble|<Mira(?:Spark|Mascot|PetSettings|CompanionPanel)/,
  );
  assert.doesNotMatch(chatDesign, /mira-chat-answer-(?:mark|bubble)/);

  assert.match(replies, turn);
  // Only the question has a surface; an answer is plain text on the page.
  assert.match(miraChat, /\.mi-question \{[^}]*background:/);
  assert.doesNotMatch(
    miraChat,
    /\.mi-answer \{|\[data-kind="answer"\] \{[^}]*(?:background|border):/,
  );
  assert.match(replies, /<MiraProgressiveAnswer[\s\S]*?<MiraAnswerActions/);
});

test("unframed answers keep the named, keyboard-accessible response actions", () => {
  assert.match(answerActions, /role="group"\s+aria-label="Aktionen für Miras Antwort"/);
  for (const label of [
    "Technische Details",
    "Miras Antwort vorlesen",
    "Miras Antwort stoppen",
    "Kopieren",
    "Merken",
  ]) {
    assert.ok(answerActions.includes(label), `missing accessible action label: ${label}`);
  }
  assert.match(answerActions, /iconOnly/);
});
