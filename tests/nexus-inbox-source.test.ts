import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const row = readFileSync("src/components/chat/NexusInboxRow.tsx", "utf8");
const styles = readFileSync("src/components/chat/nexus-chat.css", "utf8");

test("every explicit Nexus room or DM transition dismisses Mira", () => {
  const targets = [
    'setActive({ kind: "dm", id: initialDmId });',
    "setActive(target);",
    'setActive({ kind: "dm", id: conversationId });',
    'setActive({ kind: "room", id: room.id });',
    'setActive({ kind: "dm", id: dm.id });',
    'setActive({ kind: "room", id });',
    'setActive({ kind: "dm", id: d.id });',
  ];
  for (const transition of targets) {
    const start = shell.indexOf(transition);
    assert.ok(start >= 0, transition);
    const after = shell.slice(start + transition.length);
    assert.match(after, /^\s*setMiraOpen\(false\);/, transition);
  }
  assert.match(shell, /if \(!target && t && !activeRef.current\) \{\s*setActive\(t\);/);
});

test("Mira cannot expose the previous chat's call, export or action controls", () => {
  assert.match(shell, /!miraOpen && active\?\.kind === "dm" && dmPeer \?/);
  assert.match(
    shell,
    /const exportActive = useCallback\(async \(\) => \{\s*if \(!active \|\| miraOpen\) return;/,
  );
  assert.match(shell, /\{active && userId && !miraOpen && \(\s*<NexusChatInfo/);
  assert.match(shell, /\{!miraOpen && active && \([\s\S]*?aria-label="Suche"/);
  assert.match(shell, /setMiraOpen\(true\);\s*setSearchOpen\(false\);/);
});

test("opening Nexus search while Mira is shown returns to the list", () => {
  assert.match(
    shell,
    /"nexus-open-search": \(\) => \{\s*setMediaScope\(""\);\s*if \(miraOpen \|\| !active\) \{\s*setSearchOpen\(false\);\s*setMobileListOpen\(true\);\s*return;/,
  );
  assert.match(shell, /\[active, exportActive, miraOpen\]/);
});

test("the inbox preserves selection, focus and local-only status", () => {
  assert.match(styles, /\.nx-chat\[aria-current="true"\]/);
  assert.match(styles, /\.nx-chat \{[^}]*min-height: 72px;/);
  assert.match(styles, /\.nx-filters \{[\s\S]*?min-height: 44px;[\s\S]*?aria-pressed="true"/);
  assert.match(styles, /\.nx-chat \{[\s\S]*?&:focus-visible/);
  assert.match(shell, /Kein Versand an andere Geräte\./);
  assert.match(shell, /aria-label="Neuen Raum erstellen"/);
  assert.match(shell, /Erneut versuchen/);
  assert.match(shell, /Keine passenden Chats/);
});

test("all three Nexus row types expose current state, including active room and DM", () => {
  assert.match(row, /aria-current=\{current \|\| undefined\}/);
  assert.match(shell, /current=\{miraOpen\}/);
  assert.match(shell, /current=\{!miraOpen && active\?\.kind === "room" && active\.id === r\.id\}/);
  assert.match(shell, /current=\{!miraOpen && active\?\.kind === "dm" && active\.id === d\.id\}/);
});

test("favourite and mute hide behind hold or right-click and never invent an unread state", () => {
  assert.match(row, /<ContextMenuTrigger asChild>/);
  assert.match(row, /Als Favorit merken/);
  assert.match(row, /Stummschalten/);
  assert.match(row, /Ungelesen-Status nicht verfügbar/);
  assert.match(row, /Ungelesen-Status wird geladen/);
});

test("Nexus thread names keep reserved space next to the calls", () => {
  assert.match(shell, /<h1 title=\{headerTitle\}>/);
  assert.match(styles, /\.nx-head \{[\s\S]*?& h1 \{\s*flex: 1;\s*min-width: 0;/);
  assert.match(styles, /\.nx-head-title \{[\s\S]*?text-overflow: ellipsis;\s*white-space: nowrap;/);
  assert.match(shell, /role="group" aria-label="Chat-Werkzeuge"/);
});
