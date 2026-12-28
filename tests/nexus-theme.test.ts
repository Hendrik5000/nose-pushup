import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const reference = readFileSync("src/community-reference.css", "utf8");
const chat = readFileSync("src/studio-chat.css", "utf8");
const theme = chat.slice(chat.indexOf("/* Nexus-only monochrome theme"));

test("legacy cyan and violet reference palette is removed from Nexus", () => {
  assert.doesNotMatch(reference, /#50c8ff|#13bff2|#955af2|#a78bfa|rgba\(139, 92, 246/);
  assert.match(reference, /--background: #000;/);
  assert.match(reference, /--primary: #f5f5f5;/);
});

test("Nexus tokens are route-scoped and preserve light and explicit contrast modes", () => {
  assert.match(
    theme,
    /html:root\[data-theme-mode\]:not\(\[data-theme="contrast"\]\):has\(\.app-chat-shell\.alo-tablet-nexus\)/,
  );
  assert.match(theme, /--studio-paper: light-dark\(#fff, #000\)/);
  assert.match(theme, /--studio-accent: var\(--studio-ink\)/);
  assert.match(theme, /--primary: var\(--studio-ink\)/);
  assert.match(theme, /--primary-foreground: var\(--studio-paper\)/);
  assert.match(theme, /--alo-ambient-image: none/);
});

test("all Nexus navigation and conversation surfaces use the same palette", () => {
  for (const selector of [
    ".app-chat-shell.alo-tablet-nexus > aside",
    ".community-conversation",
    '.alo-page-sidebar-nav[data-app="nexus"]',
    ".alo-shell-dock",
  ]) {
    assert.ok(theme.includes(selector), selector);
  }
  assert.match(theme, /background: var\(--studio-paper\) !important/);
  assert.match(theme, /background-image: none !important/);
  // The chat itself names no colours of its own: paper, text and own bubbles follow the theme.
  const nexus = readFileSync("src/components/chat/nexus-chat.css", "utf8");
  const tokens = nexus.slice(0, nexus.indexOf("\n}\n"));
  assert.match(tokens, /--nx-paper: var\(--background\);/);
  assert.match(tokens, /--nx-ink: var\(--foreground\);/);
  for (const token of ["--nx-raised", "--nx-accent", "--nx-own"])
    assert.match(
      tokens,
      new RegExp(`${token}: light-dark\\([\\s\\S]*?var\\(--(?:primary|foreground)\\)`),
    );
});
