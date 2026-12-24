import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const editor = readFileSync("src/components/chat/NexusMessageEditor.tsx", "utf8");
const backend = readFileSync("src/lib/chat-backend.ts", "utf8");
const media = readFileSync("src/components/chat/NexusFriendFeatures.tsx", "utf8");

test("private edit is separate from the send composer and only applies a confirmed existing row", () => {
  assert.doesNotMatch(shell, /window.prompt\("Bearbeiten"/);
  assert.match(shell, /<NexusMessageEditor/);
  assert.match(shell, /const saved = await editChatMessage\(editing.owner, original, text\)/);
  assert.match(shell, /row.content === original.content/);
  assert.match(editor, /if \(!saved\)/);
  assert.match(editor, /Dein Text bleibt erhalten/);
  assert.match(backend, /\.eq\("content" as never, original.content as never\)/);
  assert.match(backend, /\.is\("edited_at" as never, null\)/);
  assert.match(backend, /\.eq\("room_id" as never, original.room_id as never\)/);
  assert.match(backend, /\.is\("conversation_id" as never, null\)/);
});

test("photo viewer is scoped to the current message and restores focus without scrolling", () => {
  assert.match(shell, /message.attachment_url === lightbox.attachmentPath/);
  assert.match(shell, /lightbox.owner === userId/);
  assert.match(shell, /<ImageLightbox image=\{visibleLightbox\}/);
  assert.match(media, /dialog.showModal\(\)/);
  assert.match(media, /origin.focus\(\{ preventScroll: true \}\)/);
  assert.match(media, /onCancel=\{/);
  assert.match(media, /className=\{messageImageFrame\}/);
  assert.match(media, /aspect-\[4\/3\]/);
  assert.match(media, /Bild nicht verfügbar/);
});

test("date separators use the display calendar at midnight instead of the UTC day", async () => {
  const { nexusDayKey, nexusDayLabel } = await import("../src/lib/nexus-conversation-view.ts");
  const before = "2026-12-23T22:59:00Z";
  const after = "2026-12-23T23:01:00Z";
  assert.equal(nexusDayKey(before, "Europe/Berlin"), "2026-12-23");
  assert.equal(nexusDayKey(after, "Europe/Berlin"), "2026-12-24");
  assert.equal(nexusDayKey(before, "UTC"), nexusDayKey(after, "UTC"));
  assert.equal(nexusDayLabel(after, "Europe/Berlin"), "24.12.2026");
  assert.equal(nexusDayKey("invalid"), null);
  assert.equal(nexusDayLabel("invalid"), "Datum unbekannt");
  assert.match(shell, /nexusDayKey\(prev.created_at\) !== nexusDayKey\(m.created_at\)/);
  assert.match(shell, /role="separator"/);
});
