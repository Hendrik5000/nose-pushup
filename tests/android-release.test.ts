import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);
const script = fileURLToPath(new URL("scripts/prepare-android-twa.mjs", root));
const template = JSON.parse(
  readFileSync(new URL("android/twa-manifest.template.json", root), "utf8"),
);
const web = JSON.parse(readFileSync(new URL("src/lib/alo-web-manifest.json", root), "utf8"));

function run(dir: string, versionCode: number, versionName: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    [
      script,
      "--work-dir",
      dir,
      "--version-code",
      String(versionCode),
      "--version-name",
      versionName,
      ...args,
    ],
    { encoding: "utf8" },
  );
}

test("Alo Android manifest retains the package, live domain, current brand, maskable icon and four shortcuts", () => {
  const dir = mkdtempSync(join(tmpdir(), "alo-android-"));
  try {
    assert.equal(run(dir, 20270101, "2027.1.1", "--unsigned").status, 0);
    const result = JSON.parse(readFileSync(join(dir, "twa-manifest.json"), "utf8"));
    assert.equal(result.packageId, "app.lovable.nosypushup");
    assert.equal(result.host, "alo-web.lovable.app");
    assert.equal(result.name, web.name);
    assert.equal(result.launcherName, "Alo");
    assert.equal(result.appVersion, "2027.1.1");
    assert.equal(result.appVersionCode, 20270101);
    assert.equal(result.minSdkVersion, 24);
    assert.equal(result.orientation, "any");
    assert.equal(result.enableNotifications, true);
    assert.equal(result.maskableIconUrl, "https://alo-web.lovable.app/alo-icon-512.png");
    assert.deepEqual(
      result.shortcuts.map((entry: { url: string }) => entry.url),
      web.shortcuts
        .slice(0, 4)
        .map((entry: { url: string }) => "https://alo-web.lovable.app" + entry.url),
    );
    assert.equal(result.shareTarget.action, "https://alo-web.lovable.app/shared");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("signed-build preparation requires an existing key and never creates one", () => {
  const dir = mkdtempSync(join(tmpdir(), "alo-android-"));
  const build = join(dir, "build");
  try {
    assert.notEqual(run(build, 20270101, "2027.1.1").status, 0);
    assert.notEqual(
      run(build, 20270101, "2027.1.1", "--key-path", join(dir, "missing.p12")).status,
      0,
    );
    const key = join(dir, "synthetic.p12");
    writeFileSync(key, "not a real credential");
    assert.equal(run(build, 20270101, "2027.1.1", "--key-path", key).status, 0);
    const result = JSON.parse(readFileSync(join(build, "twa-manifest.json"), "utf8"));
    assert.deepEqual(result.signingKey, { path: key, alias: "alo-upload" });
    assert.equal(readFileSync(key, "utf8"), "not a real credential");
    assert.notEqual(run(build, 20270101, "2027.1.1", "--unsigned", "--key-path", key).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("preparation rejects version rollback, changed app identity and unrelated nonempty directories", () => {
  const dir = mkdtempSync(join(tmpdir(), "alo-android-"));
  try {
    assert.notEqual(run(join(dir, "older"), 1, "1.0", "--unsigned").status, 0);
    assert.notEqual(run(join(dir, "wrong"), 20261231, "1.0", "--unsigned").status, 0);
    const build = join(dir, "build");
    assert.equal(run(build, 20270101, "2027.1.1", "--unsigned").status, 0);
    assert.notEqual(run(build, 20261231, "2026.12.31", "--unsigned").status, 0);
    assert.notEqual(run(build, 20270101, "2027.1.2", "--unsigned").status, 0);
    assert.equal(run(build, 20270101, "2027.1.1", "--unsigned").status, 0);
    writeFileSync(
      join(build, "twa-manifest.json"),
      JSON.stringify({ ...template, host: "example.invalid" }),
    );
    assert.notEqual(run(build, 20270102, "2027.1.2", "--unsigned").status, 0);
    writeFileSync(join(dir, "unrelated.txt"), "preserve");
    assert.notEqual(run(dir, 20270102, "2027.1.2", "--unsigned").status, 0);
    assert.equal(readFileSync(join(dir, "unrelated.txt"), "utf8"), "preserve");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Digital Asset Links contains the verified Alo upload certificate for the stable package", () => {
  const route = readFileSync(
    new URL("src/routes/[.well-known]/assetlinks[.]json.ts", root),
    "utf8",
  );
  assert.match(route, /package_name: "app\.lovable\.nosypushup"/);
  assert.match(
    route,
    /45:9E:4F:9F:4C:62:76:7D:C9:7F:61:11:D6:50:08:D6:7A:F8:C2:A4:24:B8:46:2B:35:61:8F:8E:D0:4A:E5:EA/,
  );
});
