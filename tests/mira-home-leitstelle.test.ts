import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync("src/components/mira/MiraHomeLeitstelleLink.tsx", "utf8");
const mira = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
test("home gives administrators a one-step existing fullscreen Leitstelle link in both styles", () => {
  assert.match(component, /href="\/admin#admin-leitstelle-title"/);
  assert.match(component, /aria-label="Alo Leitstelle öffnen \(Admin\)"/);
  assert.match(component, /min-h-11/);
  assert.equal(
    (mira.match(/<MiraHomeLeitstelleLink key=\{userId\} userId=\{userId\} \/>/g) ?? []).length,
    2,
  );
  assert.match(mira, /sketchLayout && sportAiView === "chat" && \(\s*<MiraHomeLeitstelleLink/);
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
