import assert from "node:assert/strict";
import { replaceAloDockPin, placeInAloDock, ALO_DOCK_DEFAULTS } from "./dock.ts";
import {
  dayView,
  recentApps,
  normalizeDockProfiles,
  resolveDockLayout,
  updateDockLayout,
  setDockSeparation,
  addDockProfile,
  filterLibraryAppsByQuery,
  sanitizeAloDockLayout,
} from "./library-data.ts";
const allowed = new Set([...ALO_DOCK_DEFAULTS, "Übungen", "Spiele"]);
const pins = [...ALO_DOCK_DEFAULTS];
assert.deepEqual(sanitizeAloDockLayout({ pins }, allowed).pins, pins);
const swapped = replaceAloDockPin(pins, pins, "Spiele", "Training", allowed);
assert.deepEqual(swapped, ["Mira", "Nexus", "Spiele", "Einstellungen"]);
assert.equal(replaceAloDockPin(swapped, pins, "Übungen", "Training", allowed), null);
const folder = {
  label: "Sport",
  id: "folder:fitness",
  apps: ["Training", "Training", "Übungen", "unknown"],
};
const base = sanitizeAloDockLayout({ pins: [folder.id, "Mira"], folders: [folder] }, allowed);
assert.deepEqual(base.folders[0].apps, ["Training", "Übungen"]);
const profiles = setDockSeparation(normalizeDockProfiles(null, base, allowed), base, true);
const phone = updateDockLayout(base, profiles, "phone", { ...base, pins: swapped }, allowed);
assert.deepEqual(resolveDockLayout(phone.base, phone.profiles, "wide", allowed), base);
const saved = addDockProfile(phone.profiles, "Abend", base.pins, "p:1");
assert.equal(addDockProfile(saved, "abend", pins, "p:2"), null);
const clean = updateDockLayout(base, saved, "wide", { folders: [], pins: base.pins }, allowed);
assert.deepEqual(clean.profiles.named[0].pins, ["Mira"]);
assert.deepEqual(clean.profiles.phone, swapped);
assert.deepEqual(placeInAloDock(pins, "Nexus", 0, allowed).slice(0, 2), ["Nexus", "Mira"]);
assert.deepEqual(recentApps('["Training","Mira","Training"]', "Mira"), ["Mira", "Training"]);
assert.equal(dayView("auto", 7).greeting, "Guten Morgen");
const catalog = [...allowed].map((label) => ({ label }));
for (const q of ["uebungen", "ubungen", "Übugnen"])
  assert.deepEqual(
    filterLibraryAppsByQuery(catalog, q, () => "").map((x) => x.label),
    ["Übungen"],
  );
console.log("Dock layout, replacements, profiles, folders, recent apps, day and search passed");
import { dockDropIndex } from "./library-data.ts";
const tabs = ["Mira", "Nexus", "Training", "Apps", "Einstellungen"];
assert.equal(dockDropIndex(tabs, pins, "Einstellungen", -150, 0, 75), 2);
assert.equal(dockDropIndex(tabs, pins, "Training", 75, 0, 75), -1);
assert.equal(dockDropIndex(tabs, pins, "Mira", 75, 60, 75), -1);
console.log("Dock drop tests passed");
