import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panel = readFileSync("src/components/admin/AloLeitstellePanel.tsx", "utf8");
const admin = readFileSync("src/routes/_authenticated/admin.tsx", "utf8");
const server = readFileSync("src/lib/studio-mail.server.ts", "utf8");
const inbox = readFileSync("src/components/mira/StudioInbox.tsx", "utf8");

test("owner-only inbox navigation is not granted by the delegated Admin UI", () => {
  assert.match(admin, /canAccessAgentMail=\{roleAccess\?\.canManage === true\}/);
  assert.match(panel, /canAccessAgentMail = false/);
  assert.match(panel, /showAgentMail = canAccessAgentMail && agentMailOpen/);
  assert.match(panel, /\{showAgentMail && \([\s\S]*?<StudioInbox key=\{userId\} \/>/);
  assert.match(server, /export async function ownerMail[\s\S]*?assertOwner\(userId\)/);
});
test("the plan stays mounted during inbox navigation and messages require intentional action", () => {
  assert.match(
    panel,
    /srcDoc=\{document\}[\s\S]*?hidden=\{showAgentMail \|\| \(chatAvailable && chatOpen\)\}/,
  );
  assert.match(panel, /setDocument\(null\);\s*setAgentMailOpen\(false\)/);
  assert.doesNotMatch(panel, /studioMail\(/);
  assert.match(inbox, /Postfach öffnen/);
  assert.match(inbox, /Antwort ausdrücklich freigeben/);
  assert.match(inbox, /if \(busy \|\| \(send && !draft\?\.review\)\) return;/);
});
