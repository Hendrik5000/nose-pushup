import { test } from "node:test";
import assert from "node:assert/strict";
import { approvedUpdates, projectSnapshot } from "../src/lib/studio-project.server";

const bot = {
  number: 487,
  user: { id: 42, type: "Bot", login: "sample[bot]" },
  labels: [{ name: "alo-agent" }, { name: "question" }],
  title: "Bitte prüfen",
  body: "Preview: https://preview.example/review",
};
test("project feed only accepts enabled bots, labeled issues and approved preview hosts", () => {
  const read = (rows: unknown[]) => approvedUpdates(rows, "42", "preview.example");
  assert.deepEqual(
    read([
      { ...bot, user: { ...bot.user, id: 41 } },
      { ...bot, labels: [] },
      { ...bot, pull_request: {} },
      { ...bot, user: { ...bot.user, type: "User" } },
    ]),
    [],
  );
  assert.deepEqual(approvedUpdates([bot], "", "preview.example"), []);
  assert.equal(read([bot])[0]?.preview, "https://preview.example/review");
  assert.equal(read([bot])[0]?.question, true);
  for (const raw of [
    "http://preview.example/",
    "https://preview.example.invalid/",
    "https://user@preview.example/",
    "https://preview.example/?token=x",
    "javascript:alert()",
  ])
    assert.equal(read([{ ...bot, body: "Preview: " + raw }])[0]?.preview, "");
});
test("project checks owner before requests and keeps verified main status when feed fails", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const env = { MIRA_GITHUB_ALLOWED_USER_ID: id, ALO_APPROVED_AGENT_IDS: "42" };
  const calls: string[] = [];
  const request: typeof fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.body, undefined);
    if (calls.length > 1) throw new Error();
    return Response.json({
      sha: "a".repeat(40),
      commit: { message: "Test", committer: { date: "2026-01-01T10:00:00Z" } },
    });
  };
  await assert.rejects(projectSnapshot("other", env, request));
  assert.equal(calls.length, 0);
  const result = await projectSnapshot(id, env, request);
  assert.equal(calls[0], "https://api.github.com/repos/Hendrik5000/nose-pushup/commits/main");
  assert.equal(result.title, "Test");
  assert.match(result.feed, /nicht abgerufen/);
  assert.equal(calls.length, 2);
});
