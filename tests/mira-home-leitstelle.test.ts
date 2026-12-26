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
  assert.match(component, /getAdminAreaAccess\(\)/);
  assert.match(component, /active && request === generation && granted === true/);
  assert.match(
    component,
    /access\?\.userId !== userId \|\| access\.granted !== true\) return null/,
  );
  assert.match(component, /setAccess\(null\)/);
  assert.match(component, /active = false/);
  assert.match(component, /removeEventListener\("visibilitychange", visibilityChanged\)/);
  assert.doesNotMatch(component, /localStorage|sessionStorage|grantAdminAccess|revokeAdminAccess/);
});
