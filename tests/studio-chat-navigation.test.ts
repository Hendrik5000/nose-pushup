import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("Nexus shares one room list across breakpoints and keeps quick actions scoped to the current chat", () => {
  const shell = read("components/chat/LocalChatShell.tsx");
  const css = read("studio-chat.css");
  assert.equal(shell.match(/\{sidebar\}/g)?.length, 1);
  // The open tray remembers its conversation, so it never follows into another chat.
  assert.match(shell, /<NexusComposer\s+scope=\{scrollScope\}/);
  assert.match(
    read("components/chat/NexusComposer.tsx"),
    /const trayOpen = active && openScope === scope/,
  );
  assert.match(
    css,
    /width < 768px[\s\S]*?community-show-list > \.community-conversation,\s*&\.community-show-conversation > \.community-mobile-list\s*\{\s*display: none/,
  );
  assert.match(css, /width >= 768px[\s\S]*?\.community-back[\s\S]*?display: none/);
});

test("both Mira composers insert tools into the draft without submitting", () => {
  const mira = read("components/mira/SuperAiPage.tsx");
  assert.equal(mira.match(/renderTools=\{/g)?.length, 2);
  assert.equal(mira.match(/onChoose=\{insertComposerTool\}/g)?.length, 3);
  assert.match(mira, /const insertComposerTool = \(prompt: string\) =>\s*setInput/);
  const picker = mira.slice(
    mira.indexOf("function MiraComposerTools"),
    mira.indexOf("function IconBtn"),
  );
  assert.match(picker, /aria-label="Mira-Werkzeug einfügen"/);
  assert.match(picker, /const prompt = template \?\? tool\?\.prompt/);
  assert.match(picker, /if \(!prompt\) return;\s*onChoose\(prompt\)/);
  assert.match(picker, /const composer = [^;]*querySelector\("textarea"\)/);
  assert.match(picker, /onComplete\?\.\(\);\s*composer\?\.focus\(\)/);
  assert.doesNotMatch(picker, /submit\(/);
});

test("desktop toggle stays outside the collapsed drawer and its links leave the tab order", () => {
  const sidebar = read("components/alo/AloPageSidebar.tsx");
  assert.match(sidebar, /defaultOpen=\{false\}/);
  assert.match(sidebar, /inert=\{!isMobile && !open\}/);
  assert.match(
    sidebar,
    /<AloPageSidebarTrigger className="studio-desktop-sidebar-toggle" \/>\s*<Sidebar\s+collapsible/,
  );
  assert.match(
    read("studio-navigation.css"),
    /studio-desktop-sidebar-toggle\s*\{\s*display: inline-flex/,
  );
});
