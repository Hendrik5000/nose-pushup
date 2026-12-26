import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { classifyAdminAccess, resolveLibraryAdminAccess } from "../src/lib/admin-access-status.ts";

test("only an exact successful server boolean grants visibility", () => {
  assert.equal(classifyAdminAccess(true, null), "granted");
  assert.equal(classifyAdminAccess(false, null), "denied");
  for (const data of [null, undefined, "true", 1, {}, []])
    assert.equal(classifyAdminAccess(data, null), "unavailable");
  assert.equal(classifyAdminAccess(true, new Error("offline")), "unavailable");
});

test("current account must match and unresolved checks never grant", () => {
  assert.equal(resolveLibraryAdminAccess(null, { userId: "a", status: "granted" }), "denied");
  assert.equal(resolveLibraryAdminAccess("b", { userId: "a", status: "granted" }), "pending");
  assert.equal(resolveLibraryAdminAccess("a", null), "pending");
  assert.equal(
    resolveLibraryAdminAccess("a", { userId: "a", status: "unavailable" }),
    "unavailable",
  );
  assert.equal(resolveLibraryAdminAccess("a", { userId: "a", status: "denied" }), "denied");
  assert.equal(resolveLibraryAdminAccess("a", { userId: "a", status: "granted" }), "granted");
});

test("read-only status uses auth and the existing role RPC, without changing route guard", () => {
  const server = readFileSync("src/lib/admin.functions.ts", "utf8");
  const status = server.slice(
    server.indexOf("export const getAdminAreaAccessStatus"),
    server.indexOf("export const getAdminRoleManagement"),
  );
  assert.match(status, /method: "GET"/);
  assert.match(status, /middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(status, /isAnonymousClaim\(context.claims.is_anonymous\)\) return "denied"/);
  assert.match(status, /has_global_role[\s\S]*p_role_name: "admin"/);
  assert.match(status, /classifyAdminAccess\(data, error\)/);
  assert.doesNotMatch(status, /grant_global_role|revoke_global_role/);
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  assert.match(
    shell,
    /libraryAccess === "unavailable"[\s\S]*?Weitere Apps konnten nicht geprüft werden/,
  );
  assert.match(shell, /onClick=\{retryAdminAccess\}/);
});
