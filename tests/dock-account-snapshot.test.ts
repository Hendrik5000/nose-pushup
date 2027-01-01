import test from "node:test";
import assert from "node:assert/strict";
import {
  captureDockAccountSnapshot,
  dockLocalStorageKey,
  dockSnapshotToStorage,
  isFreshDockSnapshot,
  sameDockAccountSnapshot,
  validDockAccountSnapshot,
  DOCK_ACCOUNT_APP_IDS,
  LOCAL_ONLY_DOCK_APP_IDS,
  type DockAccountSnapshot,
} from "../src/lib/dock-account-snapshot";
import { ALO_DOCK_DEFAULTS } from "../src/lib/alo-dock";
import fs from "node:fs/promises";
const fresh: DockAccountSnapshot = {
  pins: [...ALO_DOCK_DEFAULTS],
  folders: [],
  profiles: { separate: false, phone: null, wide: null, named: [] },
};
const custom: DockAccountSnapshot = {
  pins: ["folder:1", "mira"],
  folders: [{ id: "folder:1", label: "Spiele", apps: ["games", "darts"] }],
  profiles: {
    separate: true,
    phone: ["mira"],
    wide: ["folder:1", "nexus"],
    named: [{ id: "p:profile", name: "Abend", pins: ["folder:1"] }],
  },
};
test("read only exact account dock, including approved reset marker and all named/device arrangements", () => {
  const data = new Map<string, string>([
    ["alo-shell-dock-v2", dockSnapshotToStorage(custom)],
    [dockLocalStorageKey("b"), dockSnapshotToStorage(custom)],
    ["gta6-hub-progress-v1:a", "private"],
  ]);
  const storage = { getItem: (key: string) => data.get(key) ?? null };
  assert.equal(captureDockAccountSnapshot("a", storage), null);
  data.set(dockLocalStorageKey("a"), dockSnapshotToStorage(custom));
  assert.deepEqual(captureDockAccountSnapshot("a", storage), custom);
  data.set(
    dockLocalStorageKey("a"),
    JSON.stringify({ pins: fresh.pins, folders: [], defaultVersion: 1 }),
  );
  assert.deepEqual(captureDockAccountSnapshot("a", storage), fresh);
  assert.equal(isFreshDockSnapshot(fresh), true);
  assert.equal(isFreshDockSnapshot(custom), false);
  assert.equal(isFreshDockSnapshot({ ...fresh, pins: [] }), false);
});
test("reject arbitrary routes, contents, unknown/deleted folders and malformed metadata", () => {
  for (const bad of [
    { ...custom, apiKey: "no" },
    { ...custom, pins: ["https://example.test"] },
    { ...custom, pins: ["folder:404"] },
    { ...custom, folders: [...custom.folders, ...custom.folders] },
    { ...custom, folders: [{ id: "folder:1", label: " ", apps: ["games"] }] },
    { ...custom, folders: [{ id: "folder:1", label: "ok", apps: ["games", "games"] }] },
    { ...custom, folders: [{ id: "folder:1", label: "ok", apps: ["folder:2"] }] },
    { ...custom, profiles: { ...custom.profiles, wide: ["folder:404"] } },
    {
      ...custom,
      profiles: { ...custom.profiles, named: [...custom.profiles.named, ...custom.profiles.named] },
    },
    { ...custom, profiles: { ...custom.profiles, admin: true } },
  ])
    assert.equal(validDockAccountSnapshot(bad), false);
  const storage = { getItem: () => JSON.stringify({ ...custom, defaultVersion: 0 }) };
  assert.throws(() => captureDockAccountSnapshot("a", storage));
});
test("object ordering irrelevant but pins, folder members and profiles remain ordered", () => {
  assert.equal(sameDockAccountSnapshot(custom, JSON.parse(JSON.stringify(custom))), true);
  assert.equal(
    sameDockAccountSnapshot(custom, { ...custom, pins: [...custom.pins].reverse() }),
    false,
  );
  assert.equal(
    sameDockAccountSnapshot(custom, {
      ...custom,
      folders: [{ ...custom.folders[0]!, apps: [...custom.folders[0]!.apps].reverse() }],
    }),
    false,
  );
  assert.equal(
    sameDockAccountSnapshot(custom, { ...custom, profiles: { ...custom.profiles, phone: [] } }),
    false,
  );
});
test("allowlist matches the actual Dock catalog, with no arbitrary route or role metadata", async () => {
  const shell = await fs.readFile(
    new URL("../src/components/alo/AloMobileShell.tsx", import.meta.url),
    "utf8",
  );
  const menus = await fs.readFile(new URL("../src/lib/home-app-menus.ts", import.meta.url), "utf8");
  const shellSection = shell.slice(
    shell.indexOf("const apps: readonly App[]"),
    shell.indexOf("const CHATS_WITH_MIRA"),
  );
  const menuSection = menus.slice(
    menus.indexOf("export const HOME_OTHER_AREAS"),
    menus.indexOf("export type AloWorkspaceToolId"),
  );
  const parsed = [...shellSection.matchAll(/\bid:\s*"([^"]+)"/g)]
    .map((m) => m[1])
    .concat([...menuSection.matchAll(/\bto:\s*"\/([^"]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...DOCK_ACCOUNT_APP_IDS, ...LOCAL_ONLY_DOCK_APP_IDS].sort(), parsed.sort());
  assert.deepEqual(LOCAL_ONLY_DOCK_APP_IDS, ["news"]);
  assert.equal(validDockAccountSnapshot({ ...fresh, pins: ["news"] }), false);
});
