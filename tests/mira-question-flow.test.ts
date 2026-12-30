import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const page = read("components/mira/SuperAiPage.tsx");
const miraChat = read("components/mira/mira-chat.css");
const indicator = read("components/mira/MiraGeneratingIndicator.tsx");

function sliceBetween(source: string, start: string, end: string, from = 0) {
  const startIndex = source.indexOf(start, from);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.ok(startIndex >= 0 && endIndex > startIndex, `missing section: ${start} … ${end}`);
  return source.slice(startIndex, endIndex);
}

test("first pending question hides the empty greeting in both Mira chat layouts", () => {
  const classic = sliceBetween(
    page,
    'className="alo-classic-mira-messages',
    "displayMessages.map((m, i) => (",
  );
  const sport = sliceBetween(
    page,
    'className="sport-chat-stage',
    "displayMessages.map((m, i) => (",
  );

  assert.match(classic, /messages\.length === 0\s*&&\s*!activePendingUserMessage/);
  assert.match(sport, /messages\.length === 0\s*&&\s*!activePendingUserMessage/);
  assert.match(page, /setPendingUserMessage\(\{ sessionId: activeId, message: userMessage \}\)/);
});

test("pending user questions use the right-aligned user bubble and precede Mira's status", () => {
  const classic = sliceBetween(page, 'className="alo-classic-mira-messages', "{error && (");
  const sport = sliceBetween(
    page,
    'className="sport-chat-stage',
    'className="mira-chat-bottom-row"',
  );

  for (const view of [classic, sport]) {
    const questionIndex = view.indexOf("data-mira-pending-question");
    const indicators = [
      ...view.matchAll(
        /<MiraGeneratingIndicator label=\{marketplaceProgress \?\? undefined\} \/>/g,
      ),
    ];
    assert.equal(indicators.length, 1, "each layout renders one pending indicator");
    const statusIndex = indicators[0].index;
    assert.ok(questionIndex >= 0 && statusIndex > questionIndex);
    assert.match(view, /showActiveCompanionStatus && \(/);
    assert.match(view, /showMascot=\{!sketchLayout\}/);
    assert.match(
      view,
      /data-mira-pending-question>\s*<MiraTurn kind="question">\s*<MiraQuestion\s+text=\{activePendingUserMessage\.content\}\s+attachments=\{activePendingUserMessage\.attachments\}/,
    );
  }
  assert.match(miraChat, /&\[data-kind="question"\] \{\s*align-items: flex-end;/);
  assert.match(indicator, /role="status"\s+aria-live="polite"\s+aria-atomic="true"/);
});

test("the pending question is replaced by the saved question and real answer, and errors clear it", () => {
  const sendStart = page.indexOf("const res = await withMiraResponseDeadline(");
  const sendEnd = page.indexOf("} catch (e) {", sendStart);
  const success = page.slice(sendStart, sendEnd);
  assert.match(
    success,
    /const assistantMessage: Msg = \{\s*role: "assistant"[\s\S]*?setMessages\(\[\.\.\.nextMsgs, assistantMessage\]\)/,
  );
  assert.match(success, /setPendingUserMessage\(null\)/);
  assert.ok(success.indexOf('role: "assistant"') < success.indexOf("setPendingUserMessage(null)"));

  const failure = sliceBetween(page, "} catch (e) {", "} finally {");
  assert.match(failure, /setError\(msg\);[\s\S]*?setPendingUserMessage\(null\)/);
  assert.match(failure, /Keep the draft and local attachments/);
  // Changing the chat clears it, unless that very chat is the one still being answered.
  assert.match(
    page,
    /setPendingUserMessage\(\(pending\) =>\s*answering && pending\?\.sessionId === activeId \? pending : null,\s*\)/,
  );
});

test("each new send scrolls to its question, while the answer keeps the existing bottom-follow behavior", () => {
  const scrollEffect = sliceBetween(
    page,
    "const container = scrollRef.current;",
    "}, [messages, loading, activeId, activePendingUserMessage]);",
  );
  assert.match(scrollEffect, /activePendingUserMessage \? pendingQuestionRef\.current : null/);
  assert.match(scrollEffect, /question\.getBoundingClientRect\(\)\.top/);
  assert.match(scrollEffect, /container\.scrollTo\([\s\S]*?container\.scrollTop \+ questionOffset/);
  assert.match(scrollEffect, /container\.scrollTo\(\{ top: container\.scrollHeight, behavior \}\)/);
  assert.match(page, /setPendingUserMessage\(\{ sessionId: activeId, message: userMessage \}\)/);
});

test("question scrolling and the writing indicator respect reduced-motion preferences", () => {
  const scrollEffect = sliceBetween(
    page,
    "const container = scrollRef.current;",
    "}, [messages, loading, activeId, activePendingUserMessage]);",
  );
  assert.match(scrollEffect, /prefersReducedMotion\(\) \? "auto" : "smooth"/);
  // Every animation of the conversation sits behind both switches: system and Alo.
  const [still, moving] = miraChat.split("@media (prefers-reduced-motion: no-preference)");
  assert.doesNotMatch(still, /animation:/);
  assert.match(moving, /html:not\(\[data-alo-motion="reduced"\]\) \{[\s\S]*?\.mi-thinking \{/);
});

test("leaving the chat cancels a pending send without leaving its spinner or send lock", () => {
  const viewCleanup = sliceBetween(page, "useEffect(\n    () => () => {", "},\n    [sportAiView],");
  assert.match(
    viewCleanup,
    /generationRef\.current \+= 1;[\s\S]*?if \(sendingRef\.current\)[\s\S]*?sendingRef\.current = false;[\s\S]*?setPendingUserMessage\(null\);[\s\S]*?setLoading\(false\);/,
  );
});
