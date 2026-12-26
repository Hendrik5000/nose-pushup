import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync("src/routes/_authenticated/admin.tsx", "utf8");

test("Leitstelle and release digest render inside separate account-scoped recovery boundaries", () => {
  const first = source.match(
    /<AloErrorBoundary section="Leitstelle"[\s\S]*?<\/AloErrorBoundary>/,
  )?.[0];
  const second = source.match(
    /<AloErrorBoundary section="Feature-Digest"[\s\S]*?<\/AloErrorBoundary>/,
  )?.[0];
  assert.ok(first && second);
  assert.match(first, /key=\{`leitstelle-\$\{user.id\}`\}/);
  assert.match(second, /key=\{`digest-\$\{user.id\}`\}/);
  assert.match(first, /<AloLeitstellePanel/);
  assert.match(first, /canAccessAgentMail=\{roleAccess\?\.canManage === true\}/);
  assert.doesNotMatch(first, /FeatureReleaseDigestPanel/);
  assert.match(second, /<FeatureReleaseDigestPanel\s*\/>/);
  assert.doesNotMatch(second, /AloLeitstellePanel/);
});

test("recovery never unblocks the server access gate or role management", () => {
  const loader = source.slice(
    source.indexOf("beforeLoad:"),
    source.indexOf("component: AdminOverview"),
  );
  assert.match(loader, /if \(!\(await getAdminAreaAccess\(\)\)\)/);
  assert.match(loader, /throw redirect\(/);
  assert.match(source, /roleAccess\?\.canManage && \([\s\S]*admin-role-management-title/);
  assert.match(source, /await getAdminRoleManagement\(\)/);
  assert.match(source, /if \(!result.canManage\) throw/);
});
