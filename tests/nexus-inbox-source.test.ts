import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const styles = readFileSync("src/studio-chat.css", "utf8");

test("every explicit Nexus room or DM transition dismisses Mira", () => {
  const targets = [
    'setActive({ kind: "dm", id: initialDmId });',
    "setActive(target);",
    'setActive({ kind: "dm", id: conversationId });',
    'setActive({ kind: "room", id: room.id });',
    'setActive({ kind: "dm", id: dm.id });',
    'setActive({ kind: "room", id: r.id });',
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
  assert.match(shell, /const conversationActions = miraOpen \? null : \(/);
  assert.match(shell, /\{!miraOpen && \(\s*<details className="community-conversation-menu">/);
  assert.match(shell, /setMiraOpen\(true\);\s*setSearchOpen\(false\);/);
});

test("opening Nexus search while Mira is shown returns to the list", () => {
  assert.match(
    shell,
    /"nexus-open-search": \(\) => \{\s*setMediaScope\(""\);\s*if \(miraOpen \|\| !active\) \{\s*setSearchOpen\(false\);\s*setMobileListOpen\(true\);\s*return;/,
  );
  assert.match(shell, /\[active, exportActive, miraOpen\]/);
});

test("compact inbox styles preserve selection, focus and local-only status", () => {
  const start = styles.indexOf("/* Nexus inbox:");
  assert.ok(start >= 0);
  const inbox = styles.slice(start);
  assert.match(inbox, /--nexus-inbox-paper: #000;/);
  assert.match(inbox, /\[aria-current="true"\]/);
  assert.match(inbox, /\[aria-pressed="true"\]/);
  assert.match(inbox, /min-height: 60px;/);
  assert.match(inbox, /min-height: 44px;/);
  assert.match(inbox, /focus-visible/);
  assert.match(shell, /aria-current=\{miraOpen \|\| undefined\}/);
  assert.match(shell, /Kein Versand an andere Geräte\./);
  assert.match(shell, /aria-label="Neuen Raum erstellen"/);
  assert.match(shell, /Erneut versuchen/);
  assert.match(shell, /Keine passenden Chats/);
});

test("all three Nexus row types expose current state, including active room and DM", () => {
  assert.match(shell, /aria-current=\{miraOpen \|\| undefined\}/);
  assert.match(
    shell,
    /aria-current=\{!miraOpen && active\?\.kind === "room" && active\.id === r\.id\}/,
  );
  assert.match(
    shell,
    /aria-current=\{!miraOpen && active\?\.kind === "dm" && active\.id === d\.id\}/,
  );
  assert.match(
    styles,
    /\[aria-current="true"\]\s*\{\s*background: var\(--nexus-inbox-selected\) !important;/,
  );
});

test("Nexus thread names have reserved space and actions wrap independently", () => {
  const heading = shell.slice(
    shell.indexOf('className="community-conversation-heading"'),
    shell.indexOf('className="alo-nexus-thread-tools"'),
  );
  assert.match(heading, /<h1 title=\{headerTitle\}>\{headerTitle\}<\/h1>/);
  assert.doesNotMatch(heading, /callButtons|AloPageSidebarTrigger/);
  const topbar = styles.slice(styles.indexOf("/* Nexus thread:"));
  assert.match(topbar, /flex-wrap: wrap;/);
  assert.match(topbar, /flex: 1 1 12rem;/);
  assert.match(topbar, /text-overflow: ellipsis;\s*white-space: nowrap;/);
  assert.match(topbar, /flex-basis: 100%;/);
  assert.match(topbar, /min-width: 44px;/);
  assert.match(topbar, /textarea \{\s*order: -1;\s*flex: 1 0 100%;/);
  assert.match(shell, /role="group" aria-label="Chat und Navigation"/);
});
