import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasAloDock } from "../src/lib/alo-area-dock";

const read = (file: string) => readFileSync(`src/${file}`, "utf8");

test("plain and legacy app-library links share one shell, without the former directory", () => {
  const route = read("routes/_authenticated/areas.tsx");
  const layout = read("routes/_authenticated/route.tsx");
  const shell = read("components/alo/AloMobileShell.tsx");

  assert.match(route, /createFileRoute\("\/_authenticated\/areas"\)/);
  assert.match(route, /component: \(\) => null/);
  assert.doesNotMatch(route, /HomeAppMenuLayout|studio-areas/);
  assert.match(layout, /const library = pathname === "\/areas";/);
  assert.match(layout, /const useAloDock = hasAloDock\(pathname, gameOpen\);/);
  assert.ok(hasAloDock("/ai") && hasAloDock("/areas"));
  assert.doesNotMatch(layout, /get\("view"\) === "library"/);
  assert.match(shell, /Alle Alo-Apps/);
  assert.match(shell, /HOME_OTHER_AREAS\.map/);
  assert.match(shell, /href: "\/exercises"/);
  assert.match(shell, /title=\{app.description\}/);
});

test("the private Leitstelle is no longer linked from the general app catalog", () => {
  const shell = read("components/alo/AloMobileShell.tsx");
  const admin = read("routes/_authenticated/admin.tsx");
  assert.doesNotMatch(shell, /id: "leitstelle"|alo-leitstelle\.steadymast129\.chatgpt\.site/);
  assert.match(admin, /<AloLeitstellePanel\s+key=\{user.id\}\s+userId=\{user.id\}/);
  assert.match(admin, /canAccessAgentMail=\{roleAccess\?\.canManage === true\}/);
});
