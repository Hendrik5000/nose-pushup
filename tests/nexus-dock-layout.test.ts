import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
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
  assert.match(layout, /position: static !important;\s*flex: 0 0 auto;/);
  assert.match(layout, /width: calc\(100% - 16px\)/);
});

test("secondary navigation moves into actions but voice and video remain in the main row", () => {
  const toolbar = shell.slice(
    shell.indexOf('className="alo-nexus-thread-tools"'),
    shell.indexOf("{miraOpen && userId ?"),
  );
  assert.match(toolbar, /\{callButtons\}/);
  const menu = toolbar.slice(toolbar.indexOf("{!miraOpen &&"));
  assert.match(menu, /\{conversationActions\}/);
  assert.match(menu, /<AloPageSidebarTrigger/);
  assert.match(menu, /aria-label="Zur Alo-Startseite"/);
  assert.match(layout, /flex-wrap: nowrap;/);
  assert.match(layout, /flex-basis: 0;/);
});

test("status, tools and composer keep theme-neutral colors and quick send remains reachable", () => {
  assert.match(layout, /background: var\(--alo-shell-surface\) !important/);
  assert.match(layout, /background: var\(--alo-shell-control\) !important/);
  assert.match(
    layout,
    /button\[type="submit"\] \{\s*background: var\(--alo-shell-ink\) !important/,
  );
  assert.match(shell, /<span>Schnell senden<\/span>/);
  assert.match(shell, /onClick=\{toggleVoice\}/);
  assert.match(shell, /<AttachImageButton/);
  assert.match(shell, /onClick=\{\(\) => void askMiraDraft\(\)\}/);
  assert.match(layout, /& > summary::before \{\s*content: none !important;/);
});
