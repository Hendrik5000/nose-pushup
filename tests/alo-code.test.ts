import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runAgent, systemPrompt, TOOLS } from "../src/lib/alo-code/agent.ts";
import { shortenConversation } from "../src/lib/alo-code/loop.ts";
import {
  GitHubRepository,
  parseRepositoryName,
  usefulLog,
  repairReport,
  type Repository,
} from "../src/lib/alo-code/github.ts";
import { handTaskToAloCode, readCodeCommand, taskForAloCode } from "../src/lib/alo-code/handoff.ts";
import { setAloOwner } from "../src/lib/alo-store.ts";
import { keepWork, workMemory } from "../src/lib/work-memory.ts";
import { countChanges, diffHunks } from "../src/lib/alo-code/line-diff.ts";
import {
  complete,
  findFreeCodeModel,
  FREE_CODE_MODEL,
  isFreeCodeModel,
  listModels,
  normalizeOmniRouteUrl,
  parseCompletion,
  type ChatMessage,
  type Completion,
} from "../src/lib/alo-code/omniroute.ts";
import { otherModels, strongModels } from "../src/lib/alo-code/models.ts";
import {
  CODE_SKILLS,
  MAX_PINNED_SKILLS,
  SKILL_GROUPS,
  withSkills,
} from "../src/lib/alo-code/skills.ts";
import { isSecretPath, normalizePath, Workspace } from "../src/lib/alo-code/workspace.ts";

const file = (path: string, mode = "100644") => ({ path, mode, size: 10, sha: `sha-${path}` });
const repo: Repository = {
  fullName: "me/app",
  baseBranch: "main",
  baseSha: "base",
  incomplete: false,
  files: [file("src/a.ts"), file("run.sh", "100755"), file(".env"), file(".env.example")],
};
const contents: Record<string, string> = { "src/a.ts": "one\ntwo\nthree\n", "run.sh": "echo\n" };
const workspace = () =>
  new Workspace(repo, {
    read: async ({ path }) => contents[path] ?? "",
    search: async () => [".env", "src/a.ts"],
  });
const call = (name: string, args: unknown, id = "1") => ({
  id,
  type: "function" as const,
  function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
});
const answer = (content: string | null, ...tool_calls: ReturnType<typeof call>[]): Completion => ({
  message: { role: "assistant", content, ...(tool_calls.length ? { tool_calls } : {}) },
  tokens: 5,
  cutOff: false,
});
function run(space: Workspace, answers: Completion[], maxSteps = 10) {
  const messages: ChatMessage[] = [{ role: "user", content: "Auftrag" }];
  const steps: string[] = [];
  const end = runAgent({
    messages,
    workspace: space,
    maxSteps,
    signal: new AbortController().signal,
    ask: async () => answers.shift() ?? answer("fertig"),
    onStep: (label, failed) => steps.push(`${failed ? "!" : ""}${label}`),
    onText: () => {},
    onTokens: () => {},
  });
  return { end, messages, steps };
}

test("OmniRoute addresses: https everywhere, http only on this device", () => {
  assert.equal(normalizeOmniRouteUrl("localhost:20128"), "http://localhost:20128/v1");
  assert.equal(normalizeOmniRouteUrl("http://127.0.0.1:20128/v1/"), "http://127.0.0.1:20128/v1");
  assert.equal(normalizeOmniRouteUrl("ai.example.org/omni"), "https://ai.example.org/omni/v1");
  for (const bad of [
    "",
    "http://192.168.0.5:20128",
    "http://localhost.example.org",
    "https://user:key@example.org",
    "https://example.org/?key=1",
    "ftp://example.org",
  ])
    assert.throws(() => normalizeOmniRouteUrl(bad), Error, bad);
});

test("the key goes only into the header, without following redirects", async () => {
  const seen: Array<[string, RequestInit]> = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    seen.push([url, init]);
    return Response.json({ data: [{ id: "b" }, { id: "a" }, { id: "a" }, {}] });
  }) as unknown as typeof fetch;
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "geheim" };
  assert.deepEqual(await listModels(connection, fetcher), ["a", "b"]);
  const [[url, init]] = seen;
  assert.equal(url, "https://ai.example.org/v1/models");
  assert.equal(init.redirect, "error");
  assert.equal(init.credentials, "omit");
  assert.equal((init.headers as Record<string, string>).Authorization, "Bearer geheim");
});

test("provider failures become German messages without the key", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "geheim" };
  for (const status of [401, 429, 500]) {
    const fetcher = (async () => new Response("geheim", { status })) as unknown as typeof fetch;
    await assert.rejects(
      complete(connection, FREE_CODE_MODEL, [], [], new AbortController().signal, {
        fetcher,
        wait: async () => {},
      }),
      (error: Error) => !error.message.includes("geheim") && /OmniRoute/.test(error.message),
    );
  }
});

test("unusual completions are tolerated, empty ones refused", () => {
  const parsed = parseCompletion({
    choices: [
      {
        message: { tool_calls: [{ function: { name: "read_file", arguments: { path: "a" } } }, 1] },
      },
    ],
  });
  assert.equal(parsed.message.tool_calls?.length, 1);
  assert.equal(parsed.message.tool_calls?.[0].function.arguments, '{"path":"a"}');
  assert.throws(() => parseCompletion({ choices: [] }));
});

test("repository names cannot reach another address", () => {
  assert.equal(parseRepositoryName("https://github.com/me/app.git"), "me/app");
  for (const bad of ["me", "me/app/x", "me/..", "../x", "me/app?x=1", "https://evil.org/me/app"])
    assert.throws(() => parseRepositoryName(bad), Error, bad);
});

test("secret files are invisible, unreadable and unwritable", async () => {
  for (const path of [".env", "a/.env.production", "certs/server.pem", ".ssh/config", "x/id_rsa"])
    assert.equal(isSecretPath(path), true, path);
  for (const path of [".env.example", "src/token.ts", "src/secret-santa.ts", "keyboard.ts"])
    assert.equal(isSecretPath(path), false, path);
  const space = workspace();
  assert.deepEqual(space.paths(), [".env.example", "run.sh", "src/a.ts"]);
  await assert.rejects(space.read(".env"));
  await assert.rejects(space.write(".env", "x"));
  await assert.rejects(space.write(".github/workflows/ci.yml", "x"));
  for (const bad of ["../x", "/etc/passwd", "a//b", "a\\b", "", 4])
    assert.throws(() => normalizePath(bad));
});

test("the workspace keeps the original, the file mode and only real changes", async () => {
  const space = workspace();
  await space.write("run.sh", "neu\n");
  await space.write("src/b.ts", "b");
  assert.deepEqual(space.fileChanges(), [
    { path: "run.sh", mode: "100755", content: "neu\n" },
    { path: "src/b.ts", mode: "100644", content: "b" },
  ]);
  await space.write("run.sh", "echo\n");
  await space.write("src/b.ts", null);
  assert.deepEqual(space.changes(), []);
  await assert.rejects(space.write("SRC/A.ts", "x"), /bereits/);
  await assert.rejects(space.write("src/a.ts/x", "x"), /passt nicht/);
  await space.write("src/a.ts", null);
  await assert.rejects(space.read("src/a.ts"), /gelöscht/);
});

test("the agent edits, learns from mistakes and ends with an answer", async () => {
  const space = workspace();
  const { end, messages, steps } = run(space, [
    answer("Ich schaue nach.", call("read_file", { path: "src/a.ts" })),
    answer(null, call("edit_file", { path: "src/a.ts", old_text: "o", new_text: "x" })),
    answer(null, call("edit_file", "{kaputt"), call("format_disk", {}, "2")),
    answer(null, call("edit_file", { path: "src/a.ts", old_text: "two", new_text: "$& 2" })),
    answer("Fertig."),
  ]);
  assert.equal(await end, "done");
  assert.equal(space.changes()[0].after, "one\n$& 2\nthree\n");
  assert.equal(steps.filter((step) => step.startsWith("!")).length, 3);
  const asked = messages.flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []) : []));
  assert.equal(messages.filter((m) => m.role === "tool").length, asked.length);
});

test("the step limit holds and search results never name secret files", async () => {
  const again = () => answer(null, call("search_code", { phrase: "two" }));
  const { end, messages } = run(workspace(), [again(), again(), again()], 2);
  assert.equal(await end, "limit");
  const outputs = messages.filter((m) => m.role === "tool");
  assert.equal(outputs.length, 2);
  assert.doesNotMatch(outputs[0].content ?? "", /\.env/);
});

test("stopping leaves a conversation that can be continued", async () => {
  const aborter = new AbortController();
  const messages: ChatMessage[] = [{ role: "user", content: "Auftrag" }];
  await assert.rejects(
    runAgent({
      messages,
      workspace: workspace(),
      maxSteps: 5,
      signal: aborter.signal,
      ask: async () => {
        aborter.abort();
        return answer(null, call("read_file", { path: "src/a.ts" }));
      },
      onStep: () => {},
      onText: () => {},
      onTokens: () => {},
    }),
  );
  assert.deepEqual(messages, [{ role: "user", content: "Auftrag" }]);
});

test("long conversations lose old file contents, not the task", () => {
  const messages: ChatMessage[] = [
    { role: "user", content: "Auftrag" },
    ...Array.from({ length: 20 }, (_, index): ChatMessage => ({
      role: "tool",
      tool_call_id: String(index),
      content: "x".repeat(30_000),
    })),
  ];
  const shorter = shortenConversation(messages);
  assert.equal(shorter.length, messages.length);
  assert.ok(JSON.stringify(shorter).length <= 250_000);
  assert.equal(shorter[0], messages[0]);
  assert.equal(shorter.at(-1), messages.at(-1));
});

test("the diff shows only changed places with correct line numbers", () => {
  const before = Array.from({ length: 30 }, (_, index) => `z${index + 1}`);
  const after = [...before];
  after[4] = "neu";
  after.splice(20, 0, "dazu");
  const hunks = diffHunks(before.join("\n"), after.join("\n"));
  assert.deepEqual(countChanges(hunks), { added: 2, removed: 1 });
  assert.deepEqual(
    hunks.map(({ oldStart, newStart }) => [oldStart, newStart]),
    [
      [2, 2],
      [18, 18],
    ],
  );
  assert.deepEqual(diffHunks("gleich", "gleich"), []);
  assert.deepEqual(countChanges(diffHunks(null, "a\nb\n")), { added: 2, removed: 0 });
  assert.deepEqual(countChanges(diffHunks("a\nb\n", null)), { added: 0, removed: 2 });
});

test("GitHub: a new branch first, then the same branch, never the base", async () => {
  const seen: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith("https://api.github.com/repos/me/app/"));
    const path = url.slice("https://api.github.com/repos/me/app".length);
    seen.push({ method: init.method ?? "GET", path, body: JSON.parse(String(init.body ?? "{}")) });
    if (path === "/pulls") return Response.json({ html_url: "https://github.com/me/app/pull/1" });
    return Response.json({ sha: `s${seen.length}`, tree: { sha: "tree" } });
  }) as unknown as typeof fetch;
  const github = new GitHubRepository("me/app", "t", fetcher);
  const changes = [
    { path: "a", mode: "100644", content: "neu" },
    { path: "b", mode: "100644", content: null },
  ];
  const first = await github.commit(repo, changes, "Schöner Titel!", null);
  assert.match(first.branch, /^alo-code\/[a-z0-9-]+-[0-9a-f]{8}$/);
  const opened = await github.openPullRequest(repo, first, "T", "B");
  const second = await github.commit(repo, changes, "Mehr", opened);
  assert.equal(second.branch, first.branch);
  assert.equal(second.url, "https://github.com/me/app/pull/1");
  const refs = seen.filter(({ path }) => path.startsWith("/git/refs"));
  assert.deepEqual(
    refs.map(({ method }) => method),
    ["POST", "PATCH"],
  );
  assert.equal(refs[1].body.force, false);
  assert.ok(!JSON.stringify(refs).includes("heads/main"));
  assert.deepEqual(seen[1].body.tree, [
    { path: "a", mode: "100644", type: "blob", content: "neu" },
    { path: "b", mode: "100644", type: "blob", sha: null },
  ]);
  const commits = seen.filter(({ path, method }) => path === "/git/commits" && method === "POST");
  assert.deepEqual(commits[1].body.parents, [first.commit]);
});

test("GitHub search stays inside the repository", async () => {
  let asked = "";
  const fetcher = (async (url: string) => {
    asked = new URL(url).searchParams.get("q") ?? "";
    return Response.json({
      items: [
        { path: "a.ts", repository: { full_name: "Me/App" } },
        { path: "b.ts", repository: { full_name: "other/app" } },
      ],
    });
  }) as unknown as typeof fetch;
  const found = await new GitHubRepository("me/app", "t", fetcher).search('x" repo:other/app "');
  assert.equal(asked, '"x  repo:other/app" repo:me/app');
  assert.deepEqual(found, ["a.ts"]);
});

test("keys are never written to browser storage and never sent through Alo", () => {
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  const session = read("lib/alo-code/session.ts");
  for (const [saved] of session.matchAll(/saveSetup\(input[\s\S]*?\);/g))
    assert.doesNotMatch(saved, /apiKey|token/i);
  assert.match(session, /subscribeAloOwner/);
  assert.match(read("lib/sensitive-storage.ts"), /"alo-code-setup:"/);
  for (const name of ["session", "omniroute", "github", "agent", "workspace", "handoff"])
    assert.doesNotMatch(read(`lib/alo-code/${name}.ts`), /createServerFn|console\./);
});

const live = new AbortController().signal;
const replies = (...rows: Array<Response | object>) => {
  const bodies: Array<Record<string, unknown>> = [];
  const fetcher = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const next = rows.shift();
    assert.ok(next, "more requests than expected");
    return next instanceof Response
      ? next
      : Response.json({ choices: [{ message: next, finish_reason: "stop" }] });
  }) as unknown as typeof fetch;
  return { bodies, fetcher };
};
const busy = (status = 429, wait?: string) =>
  new Response("", { status, headers: wait ? { "retry-after": wait } : {} });

test("a busy provider gets another try, an empty account does not", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "k" };
  const waits: number[] = [];
  const wait = async (ms: number) => void waits.push(ms);
  const first = replies(busy(503), busy(502, "7"), { content: "da" });
  const told: number[] = [];
  const done = await complete(connection, FREE_CODE_MODEL, [], [], live, {
    fetcher: first.fetcher,
    wait,
    onWait: (seconds) => told.push(seconds),
  });
  assert.equal(done.message.content, "da");
  assert.deepEqual(waits, [2_000, 7_000]);
  assert.deepEqual(told, [2, 7]);
  for (const rows of [
    [busy(402)],
    [busy(401)],
    [busy(429, "3600")],
    [1, 2, 3, 4].map(() => busy(503)),
  ])
    await assert.rejects(
      complete(connection, FREE_CODE_MODEL, [], [], live, {
        fetcher: replies(...rows).fetcher,
        wait,
      }),
      /OmniRoute/,
    );
});

test("repair reports keep log content local without explicit per-task approval", () => {
  const jobs = [
    { name: "Tests", state: "failed" as const, steps: ["npm test"], log: "private fixture" },
  ];
  assert.match(repairReport(jobs), /npm test/);
  assert.doesNotMatch(repairReport(jobs), /private fixture/);
  assert.match(repairReport(jobs, true), /private fixture/);
});

test("paid failures and exhausted free quota never generate automatic follow-up requests", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "fixture" };
  for (const status of [400, 422, 429, 502, 503, 504, 529]) {
    const provider = replies(busy(status), { content: "should not arrive" });
    await assert.rejects(
      complete(connection, "provider/strong", [], [], live, {
        paid: true,
        fetcher: provider.fetcher,
        wait: async () => {},
      }),
    );
    assert.equal(provider.bodies.length, 1);
  }
  const quota = replies(busy(429, "2"), { content: "should not arrive" });
  await assert.rejects(
    complete(connection, FREE_CODE_MODEL, [], [], live, {
      fetcher: quota.fetcher,
      wait: async () => {},
    }),
  );
  assert.equal(quota.bodies.length, 1);
  const free = replies(busy(503), busy(503), busy(503), busy(400), { content: "no fifth try" });
  await assert.rejects(
    complete(connection, FREE_CODE_MODEL, [], [], live, {
      fetcher: free.fetcher,
      wait: async () => {},
    }),
  );
  assert.equal(free.bodies.length, 4);
});

test("models without extra thinking are asked again without it, but only once", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "k" };
  const { bodies, fetcher } = replies(
    busy(400),
    { content: "a" },
    { content: "b" },
    { content: "c" },
  );
  const SMALL = `openrouter/${FREE_CODE_MODEL}`;
  const options = { fetcher, thorough: true };
  await complete(connection, SMALL, [], [], live, options);
  await complete(connection, SMALL, [], [], live, options);
  await complete(connection, FREE_CODE_MODEL, [], [], live, options);
  assert.deepEqual(
    bodies.map(({ model, reasoning_effort, max_tokens }) => [model, reasoning_effort, max_tokens]),
    [
      [SMALL, "high", 32_000],
      [SMALL, undefined, 8_000],
      [SMALL, undefined, 8_000],
      [FREE_CODE_MODEL, "high", 32_000],
    ],
  );
});

test("the thoughts of strong models go back unchanged until the conversation is shortened", () => {
  const details = [{ type: "reasoning.text", text: "Plan", signature: "s" }];
  const { message } = parseCompletion({
    choices: [
      {
        message: {
          content: null,
          reasoning: "Plan",
          reasoning_details: details,
          tool_calls: [{ ...call("read_file", {}), extra_content: { google: "sig" } }],
        },
      },
    ],
  });
  assert.deepEqual(message.reasoning_details, details);
  assert.equal("reasoning" in message, false);
  assert.deepEqual(message.tool_calls?.[0].extra_content, { google: "sig" });
  const plain = parseCompletion({
    choices: [{ message: { content: "x", reasoning_content: "Plan", reasoning: "Plan" } }],
  }).message;
  assert.equal(plain.reasoning_content, "Plan");
  assert.equal("reasoning" in plain, false);

  const output = (id: string, size: number): ChatMessage => ({
    role: "tool",
    tool_call_id: id,
    content: "x".repeat(size),
  });
  const short: ChatMessage[] = [{ role: "user", content: "A" }, message, output("1", 10)];
  assert.equal(shortenConversation(short)[1], message);
  const long = [...short, ...Array.from({ length: 12 }, (_, n) => output(`n${n}`, 30_000)), plain];
  const kept = shortenConversation(long);
  assert.equal("reasoning_details" in kept[1], false);
  assert.deepEqual((kept[1] as typeof message).tool_calls, message.tool_calls);
  assert.equal((kept.at(-1) as typeof plain).reasoning_content, "Plan");
});

test("the search shows lines, knows drafts and says what it left out", async () => {
  const files = Array.from({ length: 170 }, (_, n) =>
    file(`lib/f${String(n).padStart(3, "0")}.ts`),
  );
  let reads = 0;
  const asked: string[] = [];
  const space = new Workspace(
    { ...repo, files: [...files, file("lib/bild.png"), file("lib/.env"), file("src/a.ts")] },
    {
      read: async ({ path }) => {
        reads++;
        if (path === "lib/f001.ts") throw new Error("binär");
        return path === "src/a.ts" ? "one\ntwo\n" : `const a = 1;\nuse(two);\n`;
      },
      search: async (phrase) => {
        asked.push(phrase);
        return ["src/a.ts", "lib/.env", "weg.ts"];
      },
    },
  );
  await space.write("lib/f000.ts", "neu\n\ntwo\n");
  const inFolder = await space.find("two", "lib");
  assert.deepEqual(asked, [], "a folder needs no GitHub search");
  assert.equal(inFolder.lines[0], "lib/f000.ts:3: two");
  assert.equal(inFolder.lines[1], "lib/f002.ts:2: use(two);");
  assert.deepEqual([inFolder.searched, inFolder.skipped, inFolder.total], [149, 21, 149]);
  assert.equal(inFolder.lines.length, 120);
  const before = reads;
  const everywhere = await space.find("two", "");
  assert.ok(everywhere.lines.includes("src/a.ts:2: two"));
  assert.ok(!everywhere.lines.some((line) => line.includes(".env")));
  assert.ok(reads - before <= 2, "known files are not fetched again");
  await assert.rejects(space.find("  ", "lib"));
});

test("GitHub's test results: failures first, with the part of the log that explains them", async () => {
  const asked: string[] = [];
  const fetcher = (async (url: string) => {
    const path = url.slice("https://api.github.com/repos/me/app".length);
    asked.push(path);
    if (path.startsWith("/actions/runs?"))
      return Response.json({
        workflow_runs: [
          { id: 1, name: "CI", status: "completed", conclusion: "failure" },
          { id: 2, name: "Warteschlange", status: "queued", conclusion: null },
        ],
      });
    if (path.startsWith("/actions/runs/1/"))
      return Response.json({
        jobs: [
          { id: 10, name: "Format", status: "completed", conclusion: "success", steps: [] },
          {
            id: 11,
            name: "Test",
            status: "completed",
            conclusion: "failure",
            steps: [
              { name: "Install", conclusion: "success" },
              { name: "Run tests", conclusion: "failure" },
            ],
          },
          { id: 12, name: "Zu", status: "completed", conclusion: "failure", steps: [] },
        ],
      });
    if (path.startsWith("/actions/runs/2/")) return Response.json({ jobs: [] });
    if (path === "/actions/jobs/12/logs") throw new TypeError("blocked");
    return new Response(
      "2026-12-29T10:00:00.1Z ok 1\n2026-12-29T10:00:01.1Z \u001b[31m##[error]kaputt\u001b[0m\n",
    );
  }) as unknown as typeof fetch;
  const checks = await new GitHubRepository("me/app", "t", fetcher).checks("abc");
  assert.match(asked[0], /head_sha=abc/);
  assert.deepEqual(checks, [
    { name: "Test", state: "failed", steps: ["Run tests"], log: "ok 1\n##[error]kaputt\n" },
    { name: "Zu", state: "failed", steps: [], log: "" },
    { name: "Warteschlange", state: "running", steps: [], log: "" },
    { name: "Format", state: "passed", steps: [], log: "" },
  ]);
  const long = `${"a\n".repeat(9_000)}AssertionError: zwei\n${"b\n".repeat(9_000)}`;
  assert.ok(usefulLog(long).includes("AssertionError: zwei") && usefulLog(long).length <= 6_000);
  assert.equal(usefulLog("x".repeat(300)).length, 300);
});

test("a task from Mira waits for its own account only", () => {
  assert.equal(readCodeCommand("/code Baue einen Schalter"), "Baue einen Schalter");
  assert.equal(readCodeCommand(" /Code "), "");
  for (const other of ["/codex x", "code x", "Bitte /code x"])
    assert.equal(readCodeCommand(other), null, other);
  try {
    setAloOwner("a");
    handTaskToAloCode("a", " Baue ");
    assert.equal(taskForAloCode("b"), "");
    assert.equal(taskForAloCode("a"), "Baue");
    // Another account starts with nothing, and what the first one wrote is gone for good.
    setAloOwner("b");
    handTaskToAloCode("b", "Anderes");
    assert.equal(taskForAloCode("a"), "");
    assert.equal(taskForAloCode("b"), "Anderes");
  } finally {
    setAloOwner(null);
  }
});

test("work drafts end with their auth session and stale callbacks cannot erase the next draft", () => {
  try {
    setAloOwner("a");
    keepWork("a", "agent", { draft: "first session" });
    setAloOwner(null);
    setAloOwner("a");
    assert.equal(workMemory("a", "agent").draft, "");
    keepWork("a", "agent", { draft: "new session" });
    setAloOwner("a", true);
    assert.equal(workMemory("a", "agent").draft, "");
    setAloOwner("b");
    keepWork("b", "code", { draft: "keep me" });
    keepWork("a", "code", { place: "" });
    assert.equal(workMemory("b", "code").draft, "keep me");
    assert.equal(workMemory("a", "code").draft, "");
  } finally {
    setAloOwner(null);
  }
});

test("Alo Code rejects arbitrary and automatic models before any provider request", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "fixture" };
  const signal = new AbortController().signal;
  let requests = 0;
  const fetcher = (async (_url: string, init: RequestInit) => {
    requests++;
    assert.equal(JSON.parse(String(init.body)).model, FREE_CODE_MODEL);
    return Response.json({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] });
  }) as unknown as typeof fetch;
  for (const model of ["paid/model", "", "openrouter/free "])
    await assert.rejects(
      complete(connection, model, [], [], signal, { fetcher }),
      /nur openrouter\/free/,
    );
  // Even with consent there is no routing that could end at any model and any price.
  for (const model of ["auto", "openrouter/auto", "auto/best", "auto:cheap", "x/auto-fast"])
    for (const paid of [false, true])
      await assert.rejects(
        complete(connection, model, [], [], signal, { fetcher, paid }),
        /automatischen Modellwechsel/,
      );
  await assert.rejects(complete(connection, " ", [], [], signal, { fetcher, paid: true }));
  assert.equal(requests, 0);
  await complete(connection, FREE_CODE_MODEL, [], [], signal, { fetcher });
  assert.equal(requests, 1);
});

test("account closure aborts a pending GitHub commit before any later write", async () => {
  const aborter = new AbortController();
  const requests: string[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => {
    requests.push(String(init.method));
    if (init.method === "POST") aborter.abort();
    return Response.json({ sha: "tree", tree: { sha: "base" } });
  }) as unknown as typeof fetch;
  const github = new GitHubRepository("me/app", "fixture", fetcher);
  await assert.rejects(
    github.commit(
      repo,
      [{ path: "a", mode: "100644", content: "new" }],
      "title",
      null,
      aborter.signal,
    ),
  );
  assert.deepEqual(requests, ["GET", "POST"]);
});

test("the free model is found under OmniRoute's own name for it, and nothing else is", () => {
  const listed = "openrouter/openrouter/free";
  assert.equal(findFreeCodeModel(["auto", "openrouter/auto", listed]), listed);
  assert.equal(findFreeCodeModel([FREE_CODE_MODEL]), FREE_CODE_MODEL);
  assert.equal(findFreeCodeModel(["auto", "openrouter/auto", "cline/openrouter/free"]), undefined);
  for (const model of ["openrouter/auto", "openrouter/openrouter/auto", "free", undefined])
    assert.equal(isFreeCodeModel(model), false);
});

test("a stronger model is asked only with consent, and only that one", async () => {
  const connection = { baseUrl: "https://ai.example.org/v1", apiKey: "fixture" };
  const signal = new AbortController().signal;
  const asked: string[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)).model);
    return Response.json({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] });
  }) as unknown as typeof fetch;
  const model = "anbieter/gpt-9";
  await assert.rejects(complete(connection, model, [], [], signal, { fetcher }));
  await complete(connection, model, [], [], signal, { fetcher, paid: true });
  assert.deepEqual(asked, [model]);
});

test("the choice shows strong models first and never automatic or picture models", () => {
  const offered = [
    "auto",
    "openrouter/auto",
    "openrouter/openrouter/free",
    "a/claude-opus-4-1",
    "a/claude-opus-5",
    "a/gpt-5-mini",
    "a/gpt-image-2",
    "b/kleines-modell",
  ];
  const strong = strongModels(offered);
  assert.deepEqual(strong, ["a/claude-opus-5"]);
  assert.deepEqual(otherModels(offered, strong), [
    "a/claude-opus-4-1",
    "a/gpt-5-mini",
    "b/kleines-modell",
  ]);
});

test("every built-in skill is complete, unique and short enough", () => {
  assert.ok(CODE_SKILLS.length >= 25);
  assert.equal(new Set(CODE_SKILLS.map(({ id }) => id)).size, CODE_SKILLS.length);
  for (const { id, name, use, group, steps } of CODE_SKILLS) {
    assert.match(id, /^[a-z-]+$/);
    assert.ok(SKILL_GROUPS.includes(group), id);
    assert.ok(name.length <= 24 && use.length <= 100, id);
    assert.ok(steps.length > 300 && steps.length < 6_000, id);
    // The agent sees the list, not the instructions, until it asks for them.
    assert.ok(systemPrompt("me/app").includes(`- ${id}: `), id);
    assert.ok(!systemPrompt("me/app").includes(steps), id);
  }
  assert.ok(TOOLS.some(({ function: { name } }) => name === "use_skill"));
});

test("the agent loads a skill, learns from a wrong name, and a person can insist on some", async () => {
  const { end, messages, steps } = run(workspace(), [
    answer(
      null,
      call("use_skill", { skill: "react" }),
      call("use_skill", { skill: "zaubern" }, "2"),
    ),
  ]);
  assert.equal(await end, "done");
  assert.match(JSON.stringify(messages), /useEffect nur für die Verbindung nach außen/);
  assert.equal(steps[0], "Skill genutzt: React");
  assert.match(steps[1], /^!use_skill: Diesen Skill gibt es nicht\. Vorhanden: planen,/);

  assert.equal(withSkills("Auftrag", []), "Auftrag");
  const wanted = withSkills("Auftrag", ["tests", "tests", "react", "layout", "node", "python"]);
  assert.ok(wanted.startsWith("Auftrag\n"));
  assert.equal(wanted.match(/^## /gm)?.length, MAX_PINNED_SKILLS);
});

test("Alo Code continues a plan-only result and tries another path after a failure", async () => {
  const space = workspace();
  // A preexisting draft is not proof that this new task is done.
  await space.write("run.sh", "old draft\n");
  const { end, messages, steps } = run(space, [
    answer(null, call("read_file", { path: "src/missing.ts" })),
    answer("Ich würde nun die Datei ändern."),
    answer(null, call("search_code", { phrase: "two" })),
    answer("Ich habe eine Datei gefunden."),
    answer(null, call("edit_file", { path: "src/a.ts", old_text: "two", new_text: "changed" })),
    answer("Fertig."),
  ]);
  assert.equal(await end, "done");
  assert.equal(
    space.changes().find((file) => file.path === "src/a.ts")?.after,
    "one\nchanged\nthree\n",
  );
  assert.equal(space.changes().find((file) => file.path === "run.sh")?.after, "old draft\n");
  assert.equal(steps.filter((step) => step.includes("Auftrag wirklich fertig")).length, 2);
  assert.match(JSON.stringify(messages), /anderen zulässigen Weg/);
  assert.equal(
    messages.filter((m) => m.role === "user" && m.content.includes("Interne Abschlussprüfung"))
      .length,
    2,
  );
  assert.equal(messages.filter((m) => m.role === "tool").length, 3);
});

test("read-only answers remain read-only after one review; a limit and provider denial are respected", async () => {
  const readOnly = workspace();
  const question = run(readOnly, [answer("Eine Erklärung."), answer("Die Erklärung ist fertig.")]);
  assert.equal(await question.end, "done");
  assert.equal(question.steps.filter((step) => step.includes("Auftrag wirklich fertig")).length, 1);
  assert.deepEqual(readOnly.changes(), []);
  const atLimit = run(
    workspace(),
    [answer(null, call("read_file", { path: "src/a.ts" })), answer("Später.")],
    1,
  );
  assert.equal(await atLimit.end, "limit");
  assert.equal(atLimit.messages.filter((m) => m.role === "user").length, 1);
  const controller = new AbortController();
  const deniedMessages: ChatMessage[] = [{ role: "user", content: "Auftrag" }];
  let requests = 0;
  await assert.rejects(
    runAgent({
      messages: deniedMessages,
      workspace: workspace(),
      maxSteps: 10,
      signal: controller.signal,
      ask: async () => {
        requests++;
        throw new Error("Quota erschöpft");
      },
      onStep: () => {},
      onText: () => {},
      onTokens: () => {},
    }),
    /Quota erschöpft/,
  );
  assert.equal(requests, 1);
});

test("a manual stop during the additional review cannot execute later tool calls", async () => {
  const space = workspace();
  const aborter = new AbortController();
  let requests = 0;
  const messages: ChatMessage[] = [{ role: "user", content: "Auftrag" }];
  await assert.rejects(
    runAgent({
      messages,
      workspace: space,
      maxSteps: 10,
      signal: aborter.signal,
      ask: async () => {
        if (++requests === 1) return answer("Ich plane die Änderung.");
        aborter.abort();
        return answer(
          null,
          call("write_file", { path: "src/a.ts", content: "not allowed after stop" }),
        );
      },
      onStep: () => {},
      onText: () => {},
      onTokens: () => {},
    }),
  );
  assert.equal(requests, 2);
  assert.deepEqual(space.changes(), []);
});
