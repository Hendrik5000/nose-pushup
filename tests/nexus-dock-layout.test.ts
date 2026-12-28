import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
const composer = readFileSync("src/components/chat/NexusComposer.tsx", "utf8");
const info = readFileSync("src/components/chat/NexusChatInfo.tsx", "utf8");
const chatStyles = readFileSync("src/components/chat/nexus-chat.css", "utf8");
const styles = readFileSync("src/alo-mobile-shell.css", "utf8");
const layout = styles.slice(styles.indexOf("/* Nexus owns the full dock-above viewport"));

test("Nexus reserves one explicit dock row and fills the remaining viewport", () => {
  assert.match(layout, /--alo-nexus-viewport-height: 100dvh/);
  assert.match(
    layout,
    /--alo-nexus-viewport-height\) - env\(safe-area-inset-top, 0px\) - var\(--alo-shell-dock-height\)/,
  );
  assert.match(layout, /grid-template-rows: minmax\(0, 1fr\) var\(--alo-shell-dock-height\)/);
  assert.match(layout, /\.alo-page-sidebar-content \{\s*height: 100%;\s*min-height: 0 !important;/);
  assert.match(layout, /height: var\(--alo-nexus-content-height\) !important;/);
  assert.match(
    layout,
    /\.sport-chat-message-list \{\s*flex: 1 1 0 !important;\s*min-height: 0 !important;/,
  );
  assert.match(chatStyles, /\.nx-composer \{\s*flex: 0 0 auto;\s*width: min\(100% - 16px, 60rem\)/);
  assert.doesNotMatch(chatStyles, /\.nx-composer \{[^}]*position: (fixed|sticky|absolute)/);
});

test("secondary actions move into the chat info but voice and video remain in the main row", () => {
  const toolbar = shell.slice(
    shell.indexOf('className="nx-head-tools"'),
    shell.indexOf("{miraOpen && userId ?"),
  );
  assert.match(toolbar, /\{callButtons\}/);
  assert.match(toolbar, /aria-label="Suche"/);
  assert.doesNotMatch(toolbar, /Startseite|Raumdetails|exportActive/);
  assert.match(shell, /aria-label=\{`\$\{headerTitle\}: Chat-Info öffnen`\}/);
  assert.match(info, /aria-label="Zur Alo-Startseite"/);
  assert.match(shell, /<AloPageSidebarTrigger/);
});

test("surfaces and composer follow the chosen palette and quick send remains reachable", () => {
  assert.match(layout, /background: var\(--alo-shell-surface\) !important/);
  assert.match(chatStyles, /--nx-paper: var\(--background\)/);
  assert.match(
    chatStyles,
    /--nx-accent: light-dark\(\s*oklch\(from color-mix\(in oklab, var\(--primary\) [^)]*\) min\(l, 0\.5\)/,
  );
  assert.match(chatStyles, /\.nx-send \{[^}]*background: var\(--nx-accent\)/);
  assert.match(composer, />Schnell senden</);
  assert.match(shell, /onVoice=\{toggleVoice\}/);
  assert.match(composer, /<AttachImageButton/);
  assert.match(shell, /onAskMira=\{\(\) => void askMiraDraft\(\)\}/);
});

test("Nexus locks the document and ancestors, but retains independent scrollable message lists", () => {
  const pageLock = styles.slice(styles.indexOf("/* Nexus must never create a second"));
  assert.match(pageLock, /html:root:has\(\.alo-mobile-shell\[data-alo-nexus\]\) \{/);
  assert.match(pageLock, /height: var\(--alo-nexus-screen-height\) !important;/);
  assert.match(pageLock, /body \{[\s\S]*?overflow: hidden !important/);
  assert.match(pageLock, /#root,[\s\S]*?\.authenticated-shell:has[\s\S]*?max-height: 100%/);
  assert.match(pageLock, /min-height: 0 !important;/);
  assert.match(pageLock, /> \.alo-shell-dock \{\s*grid-row: 2;/);
  assert.match(
    pageLock,
    /\.sport-chat-message-list, \.community-list-scroll\)[\s\S]*?overflow-y: auto !important/,
  );
  assert.match(pageLock, /overscroll-behavior-y: contain/);
  assert.match(pageLock, /--alo-nexus-screen-height: clamp\(min\(270px, 100dvh\)/);
  assert.doesNotMatch(pageLock, /touch-action: none/);
});
