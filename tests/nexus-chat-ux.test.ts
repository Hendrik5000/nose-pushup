import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

const read = (file: string) => readFileSync(resolve(process.cwd(), "src", file), "utf8");
const shell = read("components/chat/LocalChatShell.tsx");
const row = read("components/chat/NexusMessageRow.tsx");
const menu = read("components/chat/NexusMessageMenu.tsx");
const composer = read("components/chat/NexusComposer.tsx");
const info = read("components/chat/NexusChatInfo.tsx");
const styles = read("components/chat/nexus-chat.css");

test("Nexus chat keeps honest storage and draft status in the chat info", () => {
  assert.match(info, /Speicher- und Synchronisierungsstatus/);
  assert.match(shell, /mode === "supabase" \? "Cloud-Chat" : "Nur auf diesem Gerät"/);
  assert.match(shell, /getSyncState\(\)\.message/);
  assert.match(info, /Geladene Nachrichten/);
});

test("message actions appear only on demand and stay reachable by keyboard and screen reader", () => {
  assert.match(row, /aria-label="Weitere Nachrichtenaktionen"/);
  assert.match(row, /aria-haspopup="dialog"/);
  // Invisible until the bubble is hovered or the button is focused.
  assert.match(styles, /\.nx-more \{[^}]*opacity: 0;/);
  assert.match(styles, /\.nx-bubble-wrap:hover > \.nx-more \{\s*opacity: 1;/);
  assert.match(styles, /&:focus-visible \{\s*opacity: 1;/);
  for (const action of [
    "Antworten",
    "Kopieren",
    "Anheften",
    "Bearbeiten",
    "Löschen",
    "ContentActions",
  ])
    assert.ok(menu.includes(action), action);
  assert.match(menu, /aria-label=\{`Mit \$\{emoji\} reagieren`\}/);
  assert.match(menu, /onCloseAutoFocus/);
});

test("reply is one pull or one menu entry away and never claims delivery or typing", () => {
  assert.match(row, /if \(effect === "reply"\)/);
  for (const source of [shell, row, menu, composer])
    assert.doesNotMatch(source, /zugestellt|gelesen von|schreibt gerade|zuletzt online/i);
});

test("Nexus composer keeps touch-friendly controls, safe area and reduced motion", () => {
  assert.match(composer, />Schnell senden</);
  assert.match(styles, /flex: 0 0 44px;/);
  assert.match(styles, /env\(safe-area-inset-bottom/);
  assert.match(styles, /prefers-reduced-motion: no-preference/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.match(styles, /html:not\(\[data-alo-motion="reduced"\]\)/);
});

test("Nexus messaging, drafts, realtime, attachments, calls and Mira hooks are preserved", () => {
  for (const contract of [
    "postMessage(",
    "saveDraft(",
    "ALO_REMOTE_EVENT",
    "CallButtons",
    "MiraNexusPanel",
    "reactToMessage(",
    "loadMessages(",
    "onAttachImage(",
    "askMiraDraft(",
    "<RoomTools",
  ]) {
    assert.ok(shell.includes(contract), `Missing preserved chat contract: ${contract}`);
  }
  assert.ok(composer.includes("AttachImageButton"));
});

test("favourite, mute, search, media and export share one chat info for every design", () => {
  assert.equal((shell.match(/<NexusChatInfo/g) ?? []).length, 1);
  assert.match(info, /pressed=\{room.favorite\}/);
  assert.match(info, /pressed=\{room.muted\}/);
  assert.match(info, /aria-pressed=\{pressed\}/);
  assert.match(info, /Chat exportieren/);
  assert.match(shell, /aria-label="Suche"\s+aria-pressed=\{searchOpen\}/);
});
