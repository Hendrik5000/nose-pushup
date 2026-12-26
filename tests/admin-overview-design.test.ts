import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync("src/routes/_authenticated/admin.tsx", "utf8");
test("admin heading describes actual overview, without foregrounding mass sending", () => {
  const header = source.match(/<header[\s\S]*?<\/header>/)?.[0];
  assert.ok(header);
  assert.match(header, /Leitstelle und Projektverwaltung/);
  assert.doesNotMatch(header, /Versand an alle|text-primary|bg-primary/);
  assert.match(
    header,
    /roleLoadError[\s\S]*Zugriffsdetails konnten nicht geladen werden[\s\S]*roleAccess === null[\s\S]*Zugriffsdetails werden geprüft[\s\S]*roleAccess.canManage[\s\S]*Rollenverwaltung verfügbar[\s\S]*Adminzugriff · ohne Rollenverwaltung/,
  );
});
test("server-role gate, digest confirmation component and owner controls remain", () => {
  assert.match(source, /if \(!\(await getAdminAreaAccess\(\)\)\)/);
  assert.match(source, /canAccessAgentMail=\{roleAccess\?\.canManage === true\}/);
  assert.match(source, /<FeatureReleaseDigestPanel \/>/);
  assert.match(source, /roleAccess\?\.canManage && \([\s\S]*?admin-role-management-title/);
  assert.match(source, /window.confirm\(/);
});
