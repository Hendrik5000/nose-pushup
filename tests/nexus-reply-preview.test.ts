import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const chat = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const preview = readFileSync("src/components/chat/NexusReplyPreview.tsx", "utf8");

test("visible reply references have a keyboard-focusable original", () => {
  assert.match(chat, /<NexusReplyPreview[\s\S]*?onOpen=\{\(id\) => \{\s*scrollToMessage\(id\)/);
  assert.match(
    chat,
    /function scrollToMessage\(id: string\)[\s\S]*?pane\.contains\(message\)[\s\S]*?message\.focus\(\{ preventScroll: true \}\)[\s\S]*?scrollNexusMessage\(pane, message,/,
  );
  assert.match(chat, /id=\{`msg-\$\{m\.id\}`\}\s+tabIndex=\{-1\}/);
  assert.match(preview, /type="button"[\s\S]*?aria-label="Originalnachricht öffnen"/);
});

test("reply excerpts are two lines, with an explicit unavailable state", () => {
  assert.match(preview, /WebkitLineClamp: 2/);
  assert.match(preview, /overflowWrap: "anywhere"/);
  assert.match(preview, /if \(!original\)[\s\S]*?Originalnachricht nicht verfügbar/);
  assert.match(preview, /Date\.parse\(original\.edited_at\) > Date\.parse\(answerCreatedAt\)/);
});
