import test from "node:test";
import assert from "node:assert/strict";
import { createWorkspaceSyncEngine, acknowledgeWorkspaceWrite } from "../src/lib/alo-sync-engine";
import type { AloRecord, CloudRecord } from "../src/lib/alo-store";

const local = (id: string, title: string, revision = 0): AloRecord => ({
  id,
  kind: "task",
  body: { title },
  updatedAt: "2026-12-31T00:00:00.000Z",
  revision,
  dirty: true,
  deleted: false,
});
const remote = (id: string, title: string, revision = 1): CloudRecord => ({
  id,
  kind: "task",
  body: { title },
  revision,
  deleted: false,
  updated_at: "2026-12-31T00:00:00.000Z",
});
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function fixture() {
  let owner: string | null = "a",
    epoch = 1;
  const enabled = new Map([
    ["a", true],
    ["b", true],
  ]);
  const rows = new Map<string, AloRecord[]>([
    ["a", []],
    ["b", []],
  ]);
  const writes: string[] = [];
  const statuses: string[] = [];
  const pushes: string[] = [];
  const erases: string[] = [];
  let pullImpl = async (_owner: string, _current: () => boolean): Promise<CloudRecord[]> => [];
  let pushImpl = async (_owner: string, r: AloRecord): Promise<CloudRecord | null> => ({
    ...remote(r.id, String(r.body.title), r.revision + 1),
    deleted: r.deleted,
  });
  let sessionImpl = async () => (owner ? { id: owner, registered: true } : null);
  let enabledImpl = (id: string) => enabled.get(id) === true;
  const engine = createWorkspaceSyncEngine({
    owner: () => owner,
    epoch: () => epoch,
    enabled: (id) => enabledImpl(id),
    online: () => true,
    session: () => sessionImpl(),
    verifiedUser: async () => (owner ? { id: owner, registered: true } : null),
    pull: (id, current) => pullImpl(id, current),
    push: (expected, r) => {
      pushes.push(expected + ":" + r.id);
      return pushImpl(expected, r);
    },
    erase: async (id) => {
      erases.push(id);
    },
    read: (id) => structuredClone(rows.get(id) ?? []),
    write: (id, records) => {
      writes.push(id);
      rows.set(id, structuredClone(records));
    },
    notify: () => {
      statuses.push(engine.getSyncState().phase);
    },
    now: () => 0,
  });
  return {
    engine,
    rows,
    writes,
    statuses,
    pushes,
    erases,
    enabled,
    consent: (fn: typeof enabledImpl) => {
      enabledImpl = fn;
    },
    switchTo: (id: string | null) => {
      owner = id;
      epoch++;
    },
    pull: (fn: typeof pullImpl) => {
      pullImpl = fn;
    },
    push: (fn: typeof pushImpl) => {
      pushImpl = fn;
    },
    session: (fn: typeof sessionImpl) => {
      sessionImpl = fn;
    },
  };
}

test("A→B→A ignores late old-epoch data, while B and the new A may sync independently", async () => {
  const f = fixture();
  const first = deferred<CloudRecord[]>();
  let calls = 0;
  f.pull(async (id) => {
    calls++;
    if (calls === 1) return first.promise;
    return [remote(id, id.toUpperCase())];
  });
  const old = f.engine.sync("a");
  await flush();
  f.switchTo("b");
  assert.equal(f.engine.getSyncState().phase, "local");
  await f.engine.sync("b");
  assert.equal(f.engine.getSyncState().phase, "saved");
  assert.equal(f.rows.get("b")?.[0]?.body.title, "B");
  f.switchTo("a");
  assert.equal(f.engine.getSyncState().phase, "local");
  await f.engine.sync("a");
  assert.equal(f.rows.get("a")?.[0]?.body.title, "A");
  const count = f.writes.length;
  first.resolve([remote("stale", "old A")]);
  await old;
  assert.equal(f.writes.length, count);
  assert.equal(f.rows.get("a")?.[0]?.body.title, "A");
  assert.equal(f.engine.getSyncState().phase, "saved");
});

test("in-flight edits stay dirty at acknowledged revision; stale acknowledgements never regress or clear conflicts", async () => {
  const f = fixture();
  const first = deferred<CloudRecord | null>();
  f.rows.set("a", [local("one", "old")]);
  f.push(async (expected) => {
    assert.equal(expected, "a");
    return first.promise;
  });
  const run = f.engine.sync("a");
  await flush();
  const edited = { ...local("one", "new"), updatedAt: "2026-12-31T00:01:00.000Z" };
  f.rows.set("a", [edited]);
  first.resolve(remote("one", "old", 1));
  await run;
  assert.equal(f.rows.get("a")?.[0]?.body.title, "new");
  assert.equal(f.rows.get("a")?.[0]?.dirty, true);
  assert.equal(f.rows.get("a")?.[0]?.revision, 1);
  assert.equal(f.engine.getSyncState().phase, "offline");
  const advanced = { ...edited, revision: 3 };
  assert.equal(
    acknowledgeWorkspaceWrite(advanced, local("one", "old"), remote("one", "old", 1)),
    advanced,
  );
  const conflict = {
    ...edited,
    conflict: {
      body: { title: "remote" },
      revision: 2,
      deleted: false,
      updatedAt: "2026-12-31T00:02:00.000Z",
    },
  };
  assert.equal(
    acknowledgeWorkspaceWrite(conflict, local("one", "old"), remote("one", "old", 1)),
    conflict,
  );
  f.push(async (_id, r) => remote(r.id, String(r.body.title), r.revision + 1));
  await f.engine.sync("a");
  assert.equal(f.rows.get("a")?.[0]?.revision, 2);
  assert.equal(f.rows.get("a")?.[0]?.dirty, false);
});

test("a stale or anonymous session cannot begin a pull or write", async () => {
  const f = fixture();
  let pulls = 0;
  f.pull(async () => {
    pulls++;
    return [];
  });
  f.session(async () => ({ id: "b", registered: true }));
  await f.engine.sync("a");
  assert.equal(pulls, 0);
  assert.equal(f.pushes.length, 0);
  assert.equal(f.engine.getSyncState().phase, "error");
  f.session(async () => ({ id: "a", registered: false }));
  await f.engine.sync("a");
  assert.equal(pulls, 0);
  assert.equal(f.pushes.length, 0);
});

test("erase waits same-account flights, rechecks epoch and consent, and leaves another account unchanged", async () => {
  const f = fixture();
  const pending = deferred<CloudRecord[]>();
  f.pull(async () => pending.promise);
  f.rows.set("a", [local("a-old", "A")]);
  f.rows.set("b", [local("b-old", "B")]);
  const sync = f.engine.sync("a");
  await flush();
  f.enabled.set("a", false);
  const erase = f.engine.erase("a");
  await flush();
  f.switchTo("b");
  pending.resolve([]);
  await sync;
  await assert.rejects(erase, /Konto geändert/);
  assert.deepEqual(f.erases, []);
  assert.equal(f.rows.get("a")?.[0]?.dirty, true);
  assert.equal(f.rows.get("b")?.[0]?.body.title, "B");
  f.switchTo("a");
  f.pull(async () => [{ ...remote("a-old", "unused", 1), deleted: true, body: {} }]);
  await f.engine.erase("a");
  assert.deepEqual(f.erases, ["a"]);
  assert.equal(f.rows.get("a")?.[0]?.deleted, true);
  assert.deepEqual(f.rows.get("a")?.[0]?.body, {});
  assert.equal(f.rows.get("b")?.[0]?.body.title, "B");
  f.enabled.set("a", true);
  await assert.rejects(f.engine.erase("a"), /ausschalten/);
});

test("unreadable sync consent fails closed, including explicit erasure", async () => {
  const f = fixture();
  f.consent(() => {
    throw Error("storage not available");
  });
  await f.engine.sync("a");
  assert.deepEqual(f.pushes, []);
  await assert.rejects(f.engine.erase("a"), /nicht lesbar/);
  assert.deepEqual(f.erases, []);
  assert.deepEqual(f.writes, []);
});

test("remote payloads require the requested owner and a safe revision; extra columns never enter the cache", async () => {
  const { parseWorkspaceCloudRecord } = await import("../src/lib/alo-sync-engine");
  const input = { ...remote("one", "own"), user_id: "a", revision: "2", unrelated: "ignore" };
  assert.deepEqual(parseWorkspaceCloudRecord(input, "a"), remote("one", "own", 2));
  for (const bad of [
    { ...input, user_id: "b" },
    { ...input, user_id: undefined },
    { ...input, revision: "9007199254740992" },
    { ...input, revision: "1e2" },
    { ...input, body: [] },
    { ...input, kind: "unknown" },
    { ...input, updated_at: "bad" },
  ])
    assert.equal(parseWorkspaceCloudRecord(bad, "a"), null);
});

test("late push from old owner never acknowledges data in the new session; wrong confirmations stay dirty", async () => {
  const f = fixture();
  const delayed = deferred<CloudRecord | null>();
  f.rows.set("a", [local("same-id", "old A")]);
  f.rows.set("b", [local("same-id", "new B")]);
  f.push(async (expected, r) =>
    expected === "a" ? delayed.promise : remote(r.id, String(r.body.title), r.revision + 1),
  );
  const old = f.engine.sync("a");
  await flush();
  f.switchTo("b");
  await f.engine.sync("b");
  assert.equal(f.rows.get("b")?.[0]?.body.title, "new B");
  assert.equal(f.rows.get("b")?.[0]?.dirty, false);
  const writeCount = f.writes.length;
  delayed.resolve(remote("same-id", "old A", 1));
  await old;
  assert.equal(f.writes.length, writeCount);
  assert.equal(f.rows.get("a")?.[0]?.dirty, true);
  assert.deepEqual(f.pushes, ["a:same-id", "b:same-id"]);
  f.switchTo("a");
  f.push(async () => remote("wrong-id", "not a confirmation", 1));
  await f.engine.sync("a");
  assert.equal(f.rows.get("a")?.[0]?.dirty, true);
  assert.equal(f.rows.get("a")?.[0]?.revision, 0);
  assert.equal(f.engine.getSyncState().phase, "error");
});
