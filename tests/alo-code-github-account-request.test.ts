import assert from "node:assert/strict";
import test from "node:test";
import {
  githubAccountRepo,
  githubAccountSaveWarning,
  githubAccountToken,
  isGitHubAccountToken,
  scopedGitHubRequest,
} from "../src/lib/alo-code/github-account-request";
const hash = "a".repeat(40),
  branch = "alo-code/test-12345678";
const repo = "alex/app";
const request = (method: string, path: string, body?: unknown) =>
  scopedGitHubRequest(repo, method, path, body);

test("account proxy accepts only the own repository and required GitHub reads", () => {
  assert.equal(githubAccountRepo("Alex/App"), repo);
  assert.throws(() => githubAccountRepo("https://github.com/alex/app"));
  assert.throws(() => githubAccountToken("ghp_classic"));
  assert.equal(
    githubAccountToken("github_pat_AAAAAAAAAAAAAAAAAAAA"),
    "github_pat_AAAAAAAAAAAAAAAAAAAA",
  );
  for (const path of [
    "/repos/alex/app",
    "/repos/alex/app/commits/main",
    "/repos/alex/app/git/trees/" + hash + "?recursive=1",
    "/repos/alex/app/git/blobs/" + hash,
    "/repos/alex/app/git/commits/" + hash,
    "/repos/alex/app/actions/runs?per_page=30&head_sha=" + hash,
    "/repos/alex/app/actions/runs/4/jobs?per_page=100",
    "/repos/alex/app/actions/jobs/5/logs",
    "/search/code?per_page=40&q=" + encodeURIComponent('"Hallo" repo:' + repo),
  ])
    assert.equal(request("GET", path).path, path);
  for (const path of [
    "/user",
    "//evil.test/repos/alex/app",
    "/repos/other/app",
    "/repos/alex/app-fake",
    "/repos/alex/app/../other",
    "/repos/alex/app/commits/%2e%2e",
    "/repos/alex/app/actions/secrets",
    "/search/code?per_page=40&q=" + encodeURIComponent('"Hallo" repo:other/app'),
    "/search/code?per_page=40&q=" + encodeURIComponent('"Hallo" repo:other/app repo:' + repo),
  ])
    assert.throws(() => request("GET", path), /nicht erlaubt/);
});
test("writes can create separate Alo Code branches but not push main or force", () => {
  const base = "/repos/" + repo;
  request("POST", base + "/git/trees", {
    base_tree: hash,
    tree: [{ path: "src/a.ts", mode: "100644", type: "blob", content: "x" }],
  });
  request("POST", base + "/git/commits", {
    message: "Change",
    tree: hash,
    parents: [hash],
  });
  request("POST", base + "/git/refs", {
    ref: "refs/heads/" + branch,
    sha: hash,
  });
  request("PATCH", base + "/git/refs/heads/" + branch, {
    sha: hash,
    force: false,
  });
  request("POST", base + "/pulls", {
    title: "Change",
    body: "",
    head: branch,
    base: "main",
  });
  assert.throws(() =>
    request("PATCH", base + "/git/refs/heads/main", {
      sha: hash,
      force: false,
    }),
  );
  assert.throws(() =>
    request("PATCH", base + "/git/refs/heads/" + branch, {
      sha: hash,
      force: true,
    }),
  );
  assert.throws(() => request("POST", base + "/git/refs", { ref: "refs/heads/main", sha: hash }));
  assert.throws(() => request("DELETE", base + "/git/refs/heads/" + branch));
  for (const path of [".env", ".github/workflows/ci.yml", ".github/actions/run/action.yml"]) {
    assert.throws(() =>
      request("POST", base + "/git/trees", {
        base_tree: hash,
        tree: [{ path, mode: "100644", type: "blob", content: "x" }],
      }),
    );
  }

  assert.throws(() =>
    request("POST", base + "/pulls", {
      title: "Change",
      body: "",
      head: "main",
      base: "other",
    }),
  );
  assert.throws(() =>
    request("POST", base + "/git/trees", {
      base_tree: hash,
      tree: [{ path: "../a", mode: "100644", type: "blob", content: "x" }],
    }),
  );
});

test("account-save preflight and diagnostics never echo the supplied token or remote error", () => {
  const valid = "github_pat_AAAAAAAAAAAAAAAAAAAA";
  const classic = "ghp_classic_fixture";
  assert.equal(isGitHubAccountToken(valid), true);
  assert.equal(isGitHubAccountToken(classic), false);
  assert.equal(isGitHubAccountToken("github_pat_short"), false);
  assert.equal(isGitHubAccountToken(valid + " "), false);
  assert.equal(isGitHubAccountToken(null), false);
  assert.match(githubAccountSaveWarning("token-type"), /Fine-grained GitHub-Token/);
  assert.match(
    githubAccountSaveWarning("status-unavailable"),
    /Kontospeicher konnte nicht erreicht/,
  );
  assert.match(githubAccountSaveWarning("connection-changed"), /inzwischen geändert/);
  assert.match(githubAccountSaveWarning("github-verification"), /serverseitige Prüfung/);
  assert.match(githubAccountSaveWarning("vault-write"), /Speichern nicht bestätigt/);
  assert.doesNotMatch(githubAccountSaveWarning(classic), /ghp_classic_fixture/);
});
