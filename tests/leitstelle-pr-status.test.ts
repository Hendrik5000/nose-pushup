import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync("private-admin-preview/leitstelle.html", "utf8");
const code = source.slice(
  source.indexOf("function taskPullRequestStatus("),
  source.indexOf("function render(){"),
);
const status = runInNewContext(code + ";taskPullRequestStatus");
const normalize = (value: unknown) => JSON.parse(JSON.stringify(value));

test("reports only known referenced PRs and never derives status from note text", () => {
  const task = {
    id: "sync-pr1",
    note: "GitHub #1 offen\nGitHub #2 gemergt\nGitHub #3 offen\nGitHub #4 gemergt\nText #9",
  };
  const snapshot = {
    open: [
      { number: 1, draft: false },
      { number: 2, draft: true },
    ],
    merged: [{ number: 3 }, { number: 9 }],
    time: 1000,
  };
  assert.deepEqual(normalize(status(task, snapshot)), {
    rows: [
      { number: 1, status: "offen" },
      { number: 2, status: "Entwurf" },
      { number: 3, status: "gemergt" },
      { number: 4, status: "unbekannt" },
    ],
    label: "1 offen · 1 Entwurf · 1 gemergt · 1 unbekannt",
    time: 1000,
  });
});

test("unknown or conflicting snapshot stays unknown; no fake status/live confirmation", () => {
  const task = {
    id: "sync-pr5",
    note: "GitHub #5 gemergt\nGitHub #5 offen\nGitHub #9007199254740992 offen",
  };
  assert.deepEqual(normalize(status(task, null)), {
    rows: [{ number: 5, status: "unbekannt" }],
    label: "1 unbekannt",
    time: null,
  });
  assert.equal(
    status(task, { open: [{ number: 5 }], merged: [{ number: 5 }] }).rows[0].status,
    "unbekannt",
  );
  assert.equal(status({ id: "local", note: "Notion · Beispiel #45" }, null).rows.length, 0);
});

test("snapshot refresh updates displayed badges even when plan has no write; detail links stay read-only", () => {
  const render = source.slice(
    source.indexOf("function render(){"),
    source.indexOf("form.addEventListener('submit'"),
  );
  assert.match(render, /const prStatus=taskPullRequestStatus\(x,cached\)/);
  assert.match(render, /if\(prStatus.rows.length\)meta.append/);
  const panel = render.slice(
    render.indexOf("if(prStatus.rows.length){"),
    render.indexOf("const label=el('label','Status')"),
  );
  assert.match(panel, /Live-Prüfung offen/);
  assert.match(panel, /Nicht geladene PRs bleiben unbekannt/);
  assert.match(panel, /link.rel='noopener noreferrer'/);
  assert.doesNotMatch(panel, /save\(|fetch\(|postMessage|innerHTML/);
  const apply = source.slice(
    source.indexOf("function applyGitHub(data)"),
    source.indexOf("async function requestGitHub"),
  );
  assert.match(apply, /render\(\);/);
});
