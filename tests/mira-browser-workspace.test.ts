import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MiraBrowserWorkspace,
  type MiraBrowserSnapshot,
} from "../src/lib/mira-agent/browser-workspace";
import { workspaceUrl } from "../src/lib/mira-agent/browser-policy";
import {
  extractBrowserAgentPage,
  fetchBrowserAgentPage,
  setBrowserAgentFetchForTests,
} from "../src/lib/browser-agent.server";

const home = "https://de.wikipedia.org/wiki/Test";
const next = "https://de.wikipedia.org/wiki/Nächste_Seite";
const canonicalNext = new URL(next).href;
const other = "https://github.com/example/project";

function fixture(web = true) {
  const calls: string[] = [];
  const sources: string[] = [];
  const snapshots: MiraBrowserSnapshot[] = [];
  let active = true;
  const controller = new AbortController();
  const known = new Set([home, other, "https://de.wikipedia.org/wiki/Other"]);
  const desk = {
    userId: "test-owner",
    web,
    active: () => active,
    known,
    onStep: () => {},
    onSource: ({ url }: { url: string }) => sources.push(url),
    onChange: (snapshot: MiraBrowserSnapshot) => snapshots.push(snapshot),
  };
  const makePage = (url: string) =>
    extractBrowserAgentPage(
      `<title>Page</title><p>Public information</p>
    <a href="${next}">Next</a><a href="https://github.com/">Cross host</a>
    <a href="/login">Login</a><a href="/wiki/Token?secret=1">Private query</a>
    <script>const text = '<a href="/wiki/Hidden">Hidden</a>'</script>
    <!-- <a href="/wiki/Comment">Comment</a> -->
    <template><a href="/wiki/Template">Template</a></template>`,
      url,
    );
  const browser = new MiraBrowserWorkspace(desk, async (url, owner) => {
    assert.equal(owner, desk.userId);
    calls.push(url);
    return makePage(url);
  });
  const run = async (action: string, target = "") =>
    JSON.parse(
      (
        await browser.run(
          {
            id: "call",
            type: "function",
            function: { name: "mira_browser", arguments: JSON.stringify({ action, target }) },
          },
          controller.signal,
        )
      ).output,
    );
  return {
    browser,
    calls,
    sources,
    snapshots,
    run,
    desk,
    controller,
    makePage,
    deactivate: () => {
      active = false;
    },
  };
}

test("browser opens known pages, follows the current same-origin link, keeps tabs and cached back history", async () => {
  const { run, calls, sources, snapshots } = fixture();
  const first = await run("open", home);
  assert.equal(first.page.text.includes("Public information"), true);
  assert.deepEqual(
    first.page.links.map((link: { text: string }) => link.text),
    ["Next"],
  );
  const firstId = first.page.links[0].id;
  const followed = await run("follow", firstId);
  assert.equal(followed.page.url, canonicalNext);
  await assert.rejects(run("follow", firstId), /aktuelle/);
  const two = await run("open", other);
  assert.equal(two.tabs.length, 2);
  assert.equal(two.page.url, other);
  const selected = await run("select", first.activeTab);
  assert.equal(selected.page.url, canonicalNext);
  const backed = await run("back");
  assert.equal(backed.page.url, home);
  assert.notEqual(backed.page.links[0].id, firstId);
  assert.deepEqual(calls, [home, canonicalNext, other]);
  assert.deepEqual(sources, calls);
  const closed = await run("close", two.activeTab);
  assert.equal(closed.tabs.length, 1);
  assert.equal(snapshots.at(-1)?.activeTab, first.activeTab);
  await run("close", first.activeTab);
  assert.equal((await run("inspect")).page, null);
});

test("rejects unknown pages, private/action URLs, forged links and operations without web consent", async () => {
  const normal = fixture();
  await assert.rejects(normal.run("open", "https://de.wikipedia.org/wiki/Unknown"), /bekannte/);
  await assert.rejects(normal.run("open", "http://127.0.0.1/"), /bekannte/);
  await assert.rejects(normal.run("open", "https://github.com/login"), /bekannte/);
  await assert.rejects(normal.run("follow", "https://github.com/"), /sichtbare Link-ID/);
  await assert.rejects(normal.run("submit", "anything"), /nicht verfügbar/);
  assert.equal(normal.calls.length, 0);
  const denied = fixture(false);
  await assert.rejects(denied.run("open", home), /nicht freigegeben/);
  assert.equal(denied.calls.length, 0);
});

test("page limits and account invalidation stop further reads", async () => {
  const { run, calls, deactivate } = fixture();
  for (let i = 0; i < 4; i++) await run("open", home);
  await assert.rejects(run("open", home), /vier Browser-Tabs/);
  assert.equal(calls.length, 4);
  deactivate();
  await assert.rejects(run("inspect"), /beendet/);
  await assert.rejects(run("open", home), /beendet/);
  assert.equal(calls.length, 4);
});

test("browser attempts are capped even after tabs close", async () => {
  const { run, calls } = fixture();
  for (let i = 0; i < 12; i++) {
    const open = await run("open", home);
    await run("close", open.activeTab);
  }
  await assert.rejects(run("open", home), /Browser-Limit/);
  assert.equal(calls.length, 12);
});

test("a late server response cannot update the browser or cite a page after account invalidation", async () => {
  const { desk, makePage, snapshots, sources, deactivate } = fixture();
  let resolve!: (page: ReturnType<typeof makePage>) => void;
  const browser = new MiraBrowserWorkspace(
    desk,
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const pending = browser.run(
    {
      id: "call",
      type: "function",
      function: {
        name: "mira_browser",
        arguments: JSON.stringify({ action: "open", target: home }),
      },
    },
    new AbortController().signal,
  );
  deactivate();
  resolve(makePage(home));
  await assert.rejects(pending, /beendet/);
  assert.deepEqual(snapshots, []);
  assert.deepEqual(sources, []);
  assert.deepEqual(browser.snapshot().tabs, []);
});

test("strict anonymous browser address rules block encoded actions and credential-bearing addresses", () => {
  for (const url of [
    "https://127.0.0.1/",
    "https://user:pass@github.com/project",
    "https://github.com:443/project",
    "https://github.com/project?token=abc",
    "https://github.com/project#private",
    "https://github.com/%6cogout",
    "https://github.com/path/%2Fedit",
    "https://github.com/project/delete",
    "https://de.wikipedia.org/wiki/Special:UserLogin",
    "file:///etc/passwd",
  ])
    assert.equal(workspaceUrl(url), null, url);
  assert.equal(workspaceUrl(next), canonicalNext);
});

test("actual server reader omits credentials and refuses redirects or non-allowlisted hosts", async () => {
  const seen: RequestInit[] = [];
  setBrowserAgentFetchForTests(async (_, init) => {
    seen.push(init ?? {});
    return new Response(null, { status: 302, headers: { Location: "https://127.0.0.1/" } });
  });
  try {
    await assert.rejects(fetchBrowserAgentPage(home), /Weiterleitungen/);
    await assert.rejects(fetchBrowserAgentPage("https://example.org/"), /nicht freigegeben/);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].credentials, "omit");
    assert.equal(seen[0].redirect, "manual");
    assert.equal(new Headers(seen[0].headers).has("authorization"), false);
  } finally {
    setBrowserAgentFetchForTests();
  }
});
