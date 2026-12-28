import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = readFileSync(
  new URL("../private-admin-preview/leitstelle.html", import.meta.url),
  "utf8",
);
const part = html.slice(
  html.indexOf("const qualityRequiredJobs="),
  html.indexOf("const qualityText="),
);
const context = vm.createContext({});
const quality = vm.runInContext(
  part + "\n({qualityPrNumber, qualityRun, qualityJobs, qualityVerdict})",
  context,
);
const head = "a".repeat(40);
const run = {
  id: 12,
  name: "CI",
  event: "push",
  head_sha: head,
  status: "completed",
  conclusion: "success",
};
const jobs = ["Lint & Build", "Android Agent Build", "Browser Tests"].map((name, id) => ({
  id: id + 1,
  name,
  run_id: 12,
  head_sha: head,
  status: "completed",
  conclusion: "success",
}));

test("PR numbers exclude arbitrary request paths and invalid numbers", () => {
  assert.equal(quality.qualityPrNumber("912"), 912);
  for (const invalid of ["../secret", "", "1.5", "-1", "0", "99999999", "1e2"])
    assert.equal(quality.qualityPrNumber(invalid), null);
});
test("only latest CI for exact head and event can support a result", () => {
  assert.equal(
    quality.qualityRun([run, { ...run, id: 20, head_sha: "b".repeat(40) }], head, "push").id,
    12,
  );
  assert.equal(
    quality.qualityRun([run, { ...run, id: 15, status: "in_progress" }], head, "push").id,
    15,
  );
  assert.equal(quality.qualityRun([run], head, "pull_request"), null);
});
test("all six matching job results are needed without reusing stale jobs", () => {
  const valid = quality.qualityJobs(run, jobs, head);
  const tagged = (rows: { name: string; status: string; runStatus?: string }[], event: string) =>
    rows.map((row) => ({ ...row, event }));
  const pr = tagged(valid, "pull_request");
  const push = tagged(valid, "push");
  assert.equal(quality.qualityVerdict([...pr, ...push]), "green");
  assert.equal(quality.qualityVerdict([...pr, ...pr]), "incomplete");
  const waiting = quality.qualityJobs({ ...run, status: "in_progress" }, jobs, head);
  assert.equal(quality.qualityVerdict([...pr, ...tagged(waiting, "push")]), "incomplete");
  assert.equal(quality.qualityVerdict(valid), "incomplete");
  const stale = quality.qualityJobs(
    run,
    jobs.map((job) => ({ ...job, head_sha: "b".repeat(40) })),
    head,
  );
  assert.equal(quality.qualityVerdict([...pr, ...tagged(stale, "push")]), "incomplete");
  const fail = quality.qualityJobs(
    run,
    jobs.map((job) => ({ ...job, conclusion: "skipped" })),
    head,
  );
  assert.equal(quality.qualityVerdict([...pr, ...tagged(fail, "push")]), "not-green");
});
test("admin overview separates CI, release and missing checks", () => {
  assert.match(html, /id="quality-overview"/);
  assert.match(
    html,
    /Lovable-Freigabe und tatsächliche Live-Funktion: nicht durch GitHub-CI nachgewiesen/,
  );
  assert.match(html, /current\?\.head\?\.sha!==head/);
  assert.match(html, /credentials:'omit',redirect:'error'/);
  assert.match(html, /if\(token!==qualityGeneration\)return/);
});

test("quality check fetches both events and rejects a head changed during inspection", async () => {
  const block = html.slice(
    html.indexOf("const qualityRequiredJobs="),
    html.indexOf("let qualityGeneration="),
  );
  const repo = "Hendrik5000/nose-pushup";
  let calls = 0;
  let changed = false;
  const fixture = async (url: string, options: RequestInit) => {
    assert.equal(options.credentials, "omit");
    calls++;
    const path = url.replace("https://api.github.com/repos/" + repo, "");
    if (path === "/pulls/912") {
      const currentHead = changed && calls > 1 ? "b".repeat(40) : head;
      return {
        ok: true,
        json: async () => ({
          number: 912,
          head: { sha: currentHead },
          base: { repo: { full_name: repo } },
          draft: false,
          state: "open",
        }),
      };
    }
    if (path.startsWith("/actions/runs?")) {
      const event = new URLSearchParams(path.split("?")[1]).get("event");
      const id = event === "push" ? 12 : 13;
      return { ok: true, json: async () => ({ workflow_runs: [{ ...run, id, event }] }) };
    }
    const match = path.match(/runs\/(12|13)\/jobs/);
    assert.ok(match);
    return {
      ok: true,
      json: async () => ({ jobs: jobs.map((job) => ({ ...job, run_id: Number(match[1]) })) }),
    };
  };
  const loader = vm.runInNewContext(block + "\n({loadQuality,qualityVerdict})", {
    repo,
    fetch: fixture,
    AbortSignal,
  });
  const result = await loader.loadQuality(912);
  assert.equal(loader.qualityVerdict(result.rows), "green");
  assert.equal(calls, 6);
  calls = 0;
  changed = true;
  await assert.rejects(loader.loadQuality(912), /PR wurde während der Prüfung geändert/);
});
