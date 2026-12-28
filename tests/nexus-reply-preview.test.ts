import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const chat = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const row = readFileSync("src/components/chat/NexusMessageRow.tsx", "utf8");
const styles = readFileSync("src/components/chat/nexus-chat.css", "utf8");
const preview = readFileSync("src/components/chat/NexusReplyPreview.tsx", "utf8");

test("visible reply references have a keyboard-focusable original", () => {
  assert.match(row, /<NexusReplyPreview[\s\S]*?onOpen=\{onOpenMessage\}/);
  assert.match(chat, /openQuoted = useCallback\(\(id: string\) => scrollToMessage\(id\), \[\]\)/);
  assert.match(chat, /onOpenMessage=\{openQuoted\}/);
  assert.match(
    chat,
    /function scrollToMessage\(id: string\)[\s\S]*?pane\.contains\(message\)[\s\S]*?message\.focus\(\{ preventScroll: true \}\)[\s\S]*?scrollNexusMessage\(pane, message,/,
  );
  assert.match(row, /id=\{`msg-\$\{message\.id\}`\}\s+tabIndex=\{-1\}/);
  assert.match(
    preview,
    /type="button"[\s\S]*?<span className="sr-only">Originalnachricht öffnen: <\/span>/,
  );
});

test("reply excerpts are two lines, with an explicit unavailable state", () => {
  assert.match(
    styles,
    /\.nx-quote-text \{[^}]*overflow-wrap: anywhere;[^}]*-webkit-line-clamp: 2;/,
  );
  assert.match(preview, /if \(!original\)[\s\S]*?Originalnachricht nicht verfügbar/);
  assert.match(preview, /Date\.parse\(original\.edited_at\) > Date\.parse\(answerCreatedAt\)/);
});
