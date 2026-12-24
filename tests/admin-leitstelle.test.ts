import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isLeitstelleSave,
  parseLeitstellePlan,
  withLeitstelleAdmin,
} from "../src/lib/admin-leitstelle-policy.ts";

const task = {
  id: "sample",
  title: "Test-Aufgabe",
  kind: "Aufgabe",
  priority: "Normal",
  status: "Geplant",
  due: "",
  note: "",
};

test("only verified non-guest admin role can read the module", async () => {
  let checks = 0;
  let loads = 0;
  const good = async () => {
    checks++;
    return { data: true, error: null };
  };
  const load = () => ++loads;
  for (const [user, guest] of [
    ["", false],
    ["guest", true],
    ["guest", "true"],
  ] as const) {
    await assert.rejects(withLeitstelleAdmin(user, guest, good, load), /Not authorized/);
  }
  assert.equal(checks, 0);
  assert.equal(loads, 0);
  for (const role of [
    { data: false, error: null },
    { data: "true", error: null },
    { data: true, error: "RPC unavailable" },
    { data: null, error: null },
  ]) {
    await assert.rejects(
      withLeitstelleAdmin("account", false, async () => role, load),
      /Not authorized/,
    );
  }
  await assert.rejects(
    withLeitstelleAdmin(
      "account",
      false,
      async () => {
        throw Error("offline");
      },
      load,
    ),
  );
  assert.equal(loads, 0);
  assert.equal(await withLeitstelleAdmin("admin", false, good, load), 1);
});

test("plan validation rejects duplicates, invalid state and oversized entries", () => {
  assert.deepEqual(parseLeitstellePlan([{ ...task, privateField: "ignored" }]), [task]);
  assert.equal(parseLeitstellePlan([task, task]), null);
  assert.equal(parseLeitstellePlan([{ ...task, status: "fake" }]), null);
  assert.equal(parseLeitstellePlan([{ ...task, note: "x".repeat(351) }]), null);
  assert.equal(parseLeitstellePlan(Array(501).fill(task)), null);
});

test("plan message requires the current isolated frame and matching token", () => {
  const frame = {} as Window;
  const data = { type: "alo:leitstelle:save:v1", token: "verified", request: 1, tasks: [task] };
  const valid = isLeitstelleSave({ origin: "null", source: frame, data }, frame, "verified");
  assert.deepEqual(valid, { request: 1, tasks: [task] });
  assert.equal(
    isLeitstelleSave({ origin: "https://evil", source: frame, data }, frame, "verified"),
    null,
  );
  assert.equal(
    isLeitstelleSave({ origin: "null", source: {} as Window, data }, frame, "verified"),
    null,
  );
  assert.equal(isLeitstelleSave({ origin: "null", source: frame, data }, frame, "other"), null);
});

test("ported Site code is server-only, stripped of historic snapshot and sandboxed", () => {
  const html = readFileSync("private-admin-preview/leitstelle.html", "utf8");
  const server = readFileSync("src/lib/admin-leitstelle.functions.ts", "utf8");
  const panel = readFileSync("src/components/admin/AloLeitstellePanel.tsx", "utf8");
  assert.match(server, /requireSupabaseAuth/);
  assert.match(server, /has_global_role/);
  assert.match(server, /private, no-store/);
  assert.match(server, /withLeitstelleAdmin\(/);
  assert.match(html, /alo-leitstelle-server-only-v1/);
  assert.doesNotMatch(html, /initialSync|alo-import-dec20|seed-home|localStorage|sessionStorage/);
  assert.match(html, /Notion-Aufgaben einfügen/);
  assert.match(html, /connect-src https:\/\/api.github.com/);
  assert.match(html, /credentials:'omit'/);
  assert.match(panel, /srcDoc=\{document\}/);
  assert.doesNotMatch(panel, /allow-same-origin|chatgpt\.site/);
  assert.match(panel, /browserGta6Storage\(userId\)/);
});
