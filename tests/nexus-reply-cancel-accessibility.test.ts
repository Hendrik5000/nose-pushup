import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/components/chat/NexusComposer.tsx", "utf8");
const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const styles = readFileSync("src/components/chat/nexus-chat.css", "utf8");
const start = source.indexOf("{replyTo && (");
const strip = source.slice(start, source.indexOf('className="nx-composer-row"', start));

test("reply cancel control is named, touch-friendly, and clears replyTo", () => {
  assert.notEqual(start, -1, "reply context strip should exist");
  const button = strip.match(/<button\b[\s\S]*?<\/button>/)?.[0];
  assert.ok(button, "reply context strip should contain its cancel button");
  assert.match(button, /aria-label="Antwort abbrechen"/);
  assert.match(button, /onClick=\{onCancelReply\}/);
  assert.match(shell, /onCancelReply=\{\(\) => setReplyTo\(null\)\}/);
  assert.match(source, /event\.key !== "Escape"[\s\S]*?replyTo\) onCancelReply\(\)/);
  assert.match(styles, /\.nx-replying \{[\s\S]*?& button \{[^}]*flex: 0 0 44px;\s*height: 44px;/);
  assert.match(strip, /Antwort auf: <strong>\{replyAuthor\}<\/strong>/);
  assert.match(
    strip,
    /plainNexusText\(replyTo\.content\) \|\| replyTo\.attachment_name \|\| "Anhang"/,
  );
});
