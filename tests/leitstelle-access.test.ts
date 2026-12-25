import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
const route = readFileSync("src/routes/_authenticated/admin.tsx", "utf8");
test("Leitstelle shortcut is separate from the public app catalog", () => {
  const catalog = shell.slice(shell.indexOf("const apps:"), shell.indexOf("const byId"));
  assert.doesNotMatch(catalog, /Leitstelle|\/admin/);
  assert.match(shell, /\{showLeitstelle && \(/);
  assert.match(shell, /href="\/admin#admin-leitstelle-title"/);
  assert.match(shell, /visible.length === 0 && !showAdmin && !showLeitstelle/);
});
test("visibility requires a current account and a verified true role", () => {
  assert.match(shell, /getAdminAreaAccess\(\)[\s\S]*?granted: granted === true/);
  assert.match(shell, /if \(active\) setAdminAccess\(null\)/);
  assert.match(shell, /adminAccess\?\.userId === userId &&\s*adminAccess.granted/);
  assert.match(shell, /active = false;\s*\};\s*\}, \[library, userId\]\)/);
  assert.match(route, /if \(!\(await getAdminAreaAccess\(\)\)\)/);
});
