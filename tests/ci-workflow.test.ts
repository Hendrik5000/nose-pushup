import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const job = (id: string) =>
  workflow.split(/\n(?= {2}[\w-]+:\n)/).find((part) => part.startsWith(`  ${id}:\n`)) ?? "";

/** What the long checks answer for these changed files, for example "neonhain browser". */
const needed = (files: string[], event = "pull_request") =>
  execFileSync("bash", ["scripts/ci-changes.sh", "-"], {
    env: { ...process.env, EVENT: event },
    // Non-PR events deliberately exit without consuming input. Avoid writing to a closed pipe.
    input: event === "pull_request" ? files.join("\n") : undefined,
    encoding: "utf8",
  })
    .split("\n")
    .filter((line) => line.endsWith("=true"))
    .map((line) => line.split("=")[0])
    .sort()
    .join(" ");

/** Runs what a required check does, with these results filled in. */
const passes = (id: string, values: Record<string, string>) => {
  const script = job(id).split("run: |\n")[1].split("\n\n")[0];
  const filled = script.replace(/\$\{\{ needs\.([\w.-]+) \}\}/g, (_, key: string) => {
    assert.ok(key in values, key);
    return values[key];
  });
  try {
    execFileSync("bash", ["-e", "-c", filled], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

test("every part of the split tests is started, so none is left out", () => {
  for (const [id, flag] of [
    ["regression", "--test-shard"],
    ["neonhain", "--test-shard"],
    ["browser-part", "--shard"],
  ]) {
    const parts = JSON.parse(/part: (\[.*\])/.exec(job(id))![1]) as number[];
    const total = new RegExp(`${flag}=\\$\\{\\{ matrix\\.part \\}\\}/(\\d+)`).exec(job(id))![1];
    const wanted = Array.from({ length: Number(total) }, (_, index) => index + 1);
    assert.deepEqual(parts, wanted, id);
  }
  const weights = /PWTEST_SHARD_WEIGHTS: "([\d:]+)"/.exec(job("browser-part"))![1].split(":");
  assert.equal(weights.length, 6);
  assert.ok(weights.every((weight) => /^\d+$/.test(weight) && Number(weight) > 0));
});

test("every test file belongs to exactly one of the two groups", () => {
  const files = (id: string) => globSync(/--test-shard=.* "(.+)"/.exec(job(id))![1]);
  const all = [...files("regression"), ...files("neonhain")].sort();
  assert.deepEqual(all, globSync("tests/**/*.test.ts").sort());
  assert.equal(files("neonhain").length, 12);
});

test("the required checks turn red unless every needed part passed", () => {
  const build = {
    "changes.result": "success",
    "changes.outputs.neonhain": "true",
    "lint.result": "success",
    "types.result": "success",
    "regression.result": "success",
    "neonhain.result": "success",
  };
  const browser = {
    "changes.result": "success",
    "changes.outputs.browser": "true",
    "browser-part.result": "success",
  };
  for (const [id, name, good] of [
    ["build", "Lint & Build", build],
    ["browser", "Browser Tests", browser],
  ] as const) {
    assert.ok(job(id).includes(`name: ${name}\n    if: always()\n`), name);
    assert.ok(passes(id, good), name);
    for (const part of Object.keys(good).filter((key) => key.endsWith(".result")))
      for (const result of ["failure", "cancelled", "skipped"])
        assert.ok(!passes(id, { ...good, [part]: result }), `${part} ${result}`);
  }
  const left = { "changes.outputs.neonhain": "false", "neonhain.result": "skipped" };
  assert.ok(passes("build", { ...build, ...left }));
  assert.ok(!passes("build", { ...build, ...left, "changes.outputs.neonhain": "" }));
  const quiet = { "changes.outputs.browser": "false", "browser-part.result": "skipped" };
  assert.ok(passes("browser", { ...browser, ...quiet }));
});

test("long checks rest only when nothing they look at has changed", () => {
  const all = "android browser neonhain";
  assert.equal(needed(["docs/AI-TEAM.md"], "push"), all);
  assert.equal(needed(["docs/AI-TEAM.md"], "workflow_dispatch"), all);
  assert.equal(needed([".github/workflows/ci.yml"]), all);
  assert.equal(needed(["docs/AI-TEAM.md", "README.md", "tests/food-log.test.ts"]), "");
  assert.equal(needed(["docs/AI-TEAM.md", "src/routes/auth.tsx"]), "browser");
  assert.equal(needed(["tests/browser/start.spec.ts"]), "browser");
  assert.equal(needed(["android-device-agent/app/build.gradle"]), "android");
  assert.equal(needed(["package-lock.json"]), "browser neonhain");
  assert.equal(needed(["something/new.txt"]), "browser");
});

test("the drives run again when any file they read changes", () => {
  const cases = readFileSync("tests/neonhain-city-drive.cases.ts", "utf8");
  const read = [...cases.matchAll(/"((?:private-game-preview|src|scripts|public)\/[^"]+)"/g)];
  assert.ok(read.length >= 3);
  for (const [, file] of read) assert.match(needed([file]), /neonhain/, file);
});
