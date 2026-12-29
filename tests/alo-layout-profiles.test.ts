import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveDockLayout,
  updateDockLayout,
  setDockSeparation,
  addDockProfile,
  normalizeDockProfiles,
  serializeDockWithProfiles,
  readDockProfiles,
} from "../src/lib/alo-dock-profiles.ts";
import {
  createWidgetPage,
  archiveWidgetPage,
  defaultWidgetPages,
  homeWidgetScope,
  validateWidgetPages,
  readWidgetPages,
  updateWidgetPages,
} from "../src/lib/home-widget-pages.ts";
import { getAloOwner, setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
test("dock profiles preserve shared arrangement and switch device-specific pins, old folders are sanitized", () => {
  const allowed = new Set(["mira", "nexus", "settings", "games"]);
  const base = { pins: ["mira", "nexus"], folders: [] };
  const profiles = setDockSeparation(normalizeDockProfiles(null, base, allowed), base, true);
  const updated = updateDockLayout(
    base,
    profiles,
    "phone",
    { pins: ["games"], folders: [] },
    allowed,
  );
  assert.deepEqual(updated.base.pins, ["mira", "nexus"]);
  assert.deepEqual(resolveDockLayout(updated.base, updated.profiles, "phone", allowed).pins, [
    "games",
  ]);
  assert.deepEqual(resolveDockLayout(updated.base, updated.profiles, "wide", allowed).pins, [
    "mira",
    "nexus",
  ]);
  const saved = addDockProfile(updated.profiles, "Schule", ["games"], "p:1")!;
  assert.equal(addDockProfile(saved, "Schule", ["mira"], "p:2"), null);
  assert.deepEqual(
    readDockProfiles(
      { getItem: () => serializeDockWithProfiles(updated.base, saved) },
      updated.base,
      allowed,
    ),
    saved,
  );
});
test("widget pages keep original default scope, separate scoped IDs and archive without deleting arrangement", () => {
  const v = createWidgetPage(defaultWidgetPages(), "Lernen", "p:1");
  assert.equal(v.selected, "p:1");
  assert.equal(homeWidgetScope("one", "default"), "home:one");
  assert.notEqual(
    homeWidgetScope("one", "default", "phone"),
    homeWidgetScope("one", "default", "wide"),
  );
  assert.notEqual(homeWidgetScope("one", "p:1"), homeWidgetScope("two", "p:1"));
  const archived = archiveWidgetPage(v, "p:1", true);
  assert.equal(archived.selected, "default");
  assert.equal(archived.pages[0].archived, true);
  assert.equal(archiveWidgetPage(archived, "p:1", false).pages[0].id, "p:1");
  assert.equal(validateWidgetPages({ ...v, selected: "p:missing" }), null);
});
test("widget pages account data and epoch isolate", () => {
  const owner = getAloOwner(),
    old = globalThis.window,
    rows = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => rows.get(k) ?? null,
        setItem: (k: string, v: string) => rows.set(k, v),
      },
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    updateWidgetPages("one", epoch, (p) => createWidgetPage(p, "Lernen", "p:1"));
    setAloOwner("two");
    assert.deepEqual(readWidgetPages("two", getAloOwnerEpoch()), defaultWidgetPages());
    setAloOwner("one");
    assert.throws(() => readWidgetPages("one", epoch));
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true, writable: true });
  }
});
