import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDraftBackup,
  readDraftBackup,
  type DraftBackup,
} from "../src/lib/alo-code/draft-backup";
import { Workspace } from "../src/lib/alo-code/workspace";
import type { Repository } from "../src/lib/alo-code/github";

const files = [
  { path: "src/one.ts", sha: "old-one", mode: "100644", size: 12 },
  { path: "run.sh", sha: "old-run", mode: "100755", size: 12 },
];
const repo: Repository = {
  fullName: "owner/project",
  baseBranch: "main",
  baseSha: "base-one",
  incomplete: false,
  files,
};
const source = {
  read: async (file: { path: string }) =>
    file.path === "src/one.ts" ? "export const n = 1;\n" : "echo hello\n",
  search: async () => [],
};
const workspace = (snapshot = repo) => new Workspace(snapshot, source);
async function makeBackup() {
  const draft = workspace();
  await draft.write("src/one.ts", "export const n = 2;\n");
  await draft.write("new.ts", "export const ready = true;\n");
  await draft.write("run.sh", null);
  return draft.draftBackup();
}

test("draft file round trip keeps edits, creation and deletion, even on an unrelated newer base", async () => {
  const backup = await makeBackup();
  const raw = JSON.stringify(backup);
  assert.doesNotMatch(raw, /echo hello|export const n = 1|token|password/);
  assert.deepEqual(parseDraftBackup(raw), backup);
  const target = workspace({ ...repo, baseSha: "base-two" });
  await target.restoreDraftBackup(parseDraftBackup(raw));
  assert.deepEqual(target.fileChanges(), [
    { path: "new.ts", mode: "100644", content: "export const ready = true;\n" },
    { path: "run.sh", mode: "100755", content: null },
    { path: "src/one.ts", mode: "100644", content: "export const n = 2;\n" },
  ]);
  assert.equal(await target.read("src/one.ts"), "export const n = 2;\n");
  assert.equal(
    target.changes().find((file) => file.path === "src/one.ts")?.before,
    "export const n = 1;\n",
  );
});

test("wrong repository, changed source, incomplete tree and existing draft cannot be overwritten", async () => {
  const backup = await makeBackup();
  for (const snapshot of [
    { ...repo, fullName: "other/project" },
    { ...repo, baseBranch: "other" },
    { ...repo, files: [{ ...files[0], sha: "changed" }, files[1]] },
    { ...repo, files: [files[0], { ...files[1], mode: "100644" }] },
    { ...repo, files: [...files, { path: "new.ts", sha: "other", mode: "100644", size: 1 }] },
    { ...repo, incomplete: true },
  ]) {
    const target = workspace(snapshot);
    await assert.rejects(target.restoreDraftBackup(backup));
    assert.deepEqual(target.changes(), []);
  }
  const dirty = workspace();
  await dirty.write("src/one.ts", "unsaved");
  await assert.rejects(dirty.restoreDraftBackup(backup));
  assert.equal(await dirty.read("src/one.ts"), "unsaved");
});

test("archive is untrusted: reject secret/protected paths, case twins, no-op, unknown fields and malformed entries atomically", async () => {
  const backup = await makeBackup();
  assert.throws(() => readDraftBackup({ ...backup, token: "not allowed" }));
  assert.throws(() => readDraftBackup({ ...backup, files: [{ ...backup.files[0], extra: "no" }] }));
  assert.throws(() =>
    readDraftBackup({
      ...backup,
      files: [...backup.files, { ...backup.files[0], path: backup.files[0].path.toUpperCase() }],
    }),
  );
  const withFile = (file: DraftBackup["files"][number]) => ({
    ...backup,
    files: [...backup.files, file],
  });
  for (const path of [
    ".env",
    ".github/workflows/test.yml",
    "../escape",
    "./other",
    "src/ONE.ts",
    "src/one.ts/child",
  ]) {
    const target = workspace();
    await assert.rejects(
      target.restoreDraftBackup(withFile({ path, sourceSha: null, mode: "100644", content: "no" })),
    );
    assert.deepEqual(target.changes(), []);
  }
  const noOp = workspace();
  await assert.rejects(
    noOp.restoreDraftBackup({
      ...backup,
      files: [
        {
          path: "src/one.ts",
          sourceSha: "old-one",
          mode: "100644",
          content: "export const n = 1;\n",
        },
      ],
    }),
  );
  assert.deepEqual(noOp.changes(), []);
});

test("failed original read and abort preserve the entire current workspace without partial edits", async () => {
  const backup = await makeBackup();
  const bad = new Workspace(repo, {
    ...source,
    read: async (file) => {
      if (file.path === "src/one.ts") throw new Error("offline");
      return source.read(file);
    },
  });
  await assert.rejects(bad.restoreDraftBackup(backup));
  assert.deepEqual(bad.changes(), []);
  const aborter = new AbortController();
  const interrupted = new Workspace(repo, {
    ...source,
    read: async (file) => {
      const content = await source.read(file);
      aborter.abort();
      return content;
    },
  });
  await assert.rejects(interrupted.restoreDraftBackup(backup, aborter.signal));
  assert.deepEqual(interrupted.changes(), []);
});
