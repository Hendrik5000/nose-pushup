import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync("src/components/mira/MiraHomeLeitstelleLink.tsx", "utf8");
const mira = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
const library = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
test("Mira start has no Leitstelle shortcut for any account; admins still have library access", () => {
  assert.doesNotMatch(mira, /MiraHomeLeitstelleLink|admin-leitstelle-title/);
  assert.match(library, /const showLeitstelle =\s*canSeeAdmin && matchesLibraryQuery/);
  assert.match(library, /\{showLeitstelle && \([\s\S]*?href="\/admin#admin-leitstelle-title"/);
});
test("home link fails closed with account scope, strict server confirmation and stale response guards", () => {
  assert.match(
    component,
    /createMiraHomeAccessCheck\(userId, getAdminAreaAccessStatus, setAccess\)/,
  );
  assert.match(component, /resolveLibraryAdminAccess\(userId, access\)/);
  assert.match(component, /if \(status !== "granted"\) return null/);
  assert.match(component, /document.visibilityState === "visible"/);
  assert.match(component, /controller.invalidate\(\)/);
  assert.match(component, /controller.dispose\(\)/);
  assert.match(component, /removeEventListener\("visibilitychange", visibilityChanged\)/);
  assert.match(
    component,
    /if \(status === "unavailable"\)[\s\S]*?Weitere Apps konnten nicht geprüft werden/,
  );
  assert.match(component, /setAccess\(null\);[\s\S]*?setAttempt\(/);
  assert.doesNotMatch(component, /localStorage|sessionStorage|grantAdminAccess|revokeAdminAccess/);
});
