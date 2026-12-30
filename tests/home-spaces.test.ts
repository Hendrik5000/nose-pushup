import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store";
import { dashboardLayoutStorageKey, loadLayout, saveLayout } from "../src/lib/dashboard-layout";
import {
  HOME_SPACE_TEMPLATES,
  homeSpaceLayout,
  homeSpacePageId,
  linkedHomeSpacePage,
} from "../src/lib/home-spaces";
import {
  createWidgetSpace,
  createWidgetPage,
  homeWidgetPagesKey,
  homeWidgetScope,
  readWidgetPages,
  updateWidgetPages,
} from "../src/lib/home-widget-pages";

const ids = [
  "dayStats",
  "news",
  "games",
  "nexus",
  "weeklyVolume",
  "battleStats",
  "timetable",
  "suggestions",
  "tasks",
  "week",
  "pet",
] as const;
function fixture() {
  const values = new Map<string, string>();
  let failure: string | null = null;
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (key === failure) throw Error("Storage quota");
      values.set(key, value);
    },
    removeItem: (key: string) => values.delete(key),
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage },
  });
  setAloOwner(null);
  setAloOwner("member-a");
  return {
    values,
    epoch: getAloOwnerEpoch(),
    fail: (key: string) => {
      failure = key;
    },
  };
}

test("all four Space templates use unique widgets that Home actually renders", () => {
  const dashboard = readFileSync(
    new URL("../src/components/home/HomeDashboard.tsx", import.meta.url),
    "utf8",
  );
  for (const template of HOME_SPACE_TEMPLATES) {
    const layout = homeSpaceLayout(template.id, ids);
    assert.ok(layout.length >= 3);
    assert.equal(new Set(layout.map((item) => item.id)).size, layout.length);
    for (const item of layout) assert.match(dashboard, new RegExp(`case "${item.id}":`));
    assert.notEqual(layout[0], template.layout[0], "the shared template must not be mutable");
  }
  assert.throws(() => homeSpaceLayout("school", ["timetable"]), /nicht verfügbar/);
});

test("creating and selecting a Space preserves default and existing personal layout", () => {
  const { epoch } = fixture();
  const scope = homeWidgetScope("member-a", "default");
  const existing = [{ id: "nexus", size: "md" }] as const;
  saveLayout([...existing], scope);
  updateWidgetPages("member-a", epoch, (value) => createWidgetPage(value, "Meine Seite", "p:old"));
  const oldScope = homeWidgetScope("member-a", "p:old");
  saveLayout([{ id: "tasks", size: "lg" }], oldScope);
  const result = createWidgetSpace("member-a", epoch, "school", "p:new", ids);
  assert.equal(result.selected, "p:new");
  assert.deepEqual(
    result.pages.map((page) => page.name),
    ["Meine Seite", "School Space"],
  );
  assert.deepEqual(loadLayout(scope), existing);
  assert.deepEqual(loadLayout(oldScope), [{ id: "tasks", size: "lg" }]);
  assert.deepEqual(readWidgetPages("member-a", epoch), result);
  assert.deepEqual(
    loadLayout(homeWidgetScope("member-a", "p:new")),
    homeSpaceLayout("school", ids),
  );
});

test("device-specific spaces seed both viewport layouts without changing prior arrangements", () => {
  const { epoch } = fixture();
  updateWidgetPages("member-a", epoch, (value) => ({ ...value, deviceLayouts: true }));
  createWidgetSpace("member-a", epoch, "gym", "p:gym", ids);
  for (const mode of [undefined, "phone", "wide"] as const) {
    assert.deepEqual(
      loadLayout(homeWidgetScope("member-a", "p:gym", mode)),
      homeSpaceLayout("gym", ids),
    );
  }
});

test("quota failure rolls back only new layout keys and never selects a half-created Space", () => {
  const { epoch, values, fail } = fixture();
  updateWidgetPages("member-a", epoch, (value) => ({ ...value, deviceLayouts: true }));
  const before = readWidgetPages("member-a", epoch);
  fail(dashboardLayoutStorageKey(homeWidgetScope("member-a", "p:bad", "wide")));
  assert.throws(() => createWidgetSpace("member-a", epoch, "night", "p:bad", ids));
  for (const mode of [undefined, "phone", "wide"] as const)
    assert.equal(
      values.has(dashboardLayoutStorageKey(homeWidgetScope("member-a", "p:bad", mode))),
      false,
    );
  assert.deepEqual(readWidgetPages("member-a", epoch), before);
  fail(homeWidgetPagesKey("member-a"));
  assert.throws(() => createWidgetSpace("member-a", epoch, "night", "p:bad", ids));
  assert.deepEqual(readWidgetPages("member-a", epoch), before);
  assert.equal(values.size, 1);
});

test("account switches, duplicate templates and preexisting layout keys cannot overwrite data", () => {
  const { epoch, values } = fixture();
  createWidgetSpace("member-a", epoch, "school", "p:school", ids);
  const old = Array.from(values);
  assert.throws(() => createWidgetSpace("member-a", epoch, "school", "p:duplicate", ids));
  saveLayout([{ id: "pet", size: "sm" }], homeWidgetScope("member-a", "p:occupied"));
  assert.throws(() => createWidgetSpace("member-a", epoch, "night", "p:occupied", ids));
  setAloOwner("member-b");
  assert.throws(
    () => createWidgetSpace("member-a", epoch, "gym", "p:bad", ids),
    /Konto gewechselt/,
  );
  setAloOwner("member-a");
  assert.throws(
    () => createWidgetSpace("member-a", epoch, "gym", "p:bad", ids),
    /Konto gewechselt/,
  );
  for (const [key, value] of old) assert.equal(values.get(key), value);
  assert.deepEqual(loadLayout(homeWidgetScope("member-a", "p:occupied")), [
    { id: "pet", size: "sm" },
  ]);
});

test("existing limits and corrupted page storage remain protected", () => {
  const { epoch, values } = fixture();
  for (const template of HOME_SPACE_TEMPLATES)
    createWidgetSpace("member-a", epoch, template.id, "p:" + template.id, ids);
  assert.throws(() => createWidgetSpace("member-a", epoch, "school", "p:extra", ids));
  const key = homeWidgetPagesKey("member-a");
  values.set(key, "{bad-json");
  assert.throws(() => createWidgetSpace("member-a", epoch, "school", "p:unexpected", ids));
  assert.equal(values.get(key), "{bad-json");
});

test("a personal Space page adopts its existing built-in arrangement without erasing it", () => {
  const { epoch } = fixture();
  const id = homeSpacePageId("school");
  const scope = homeWidgetScope("member-a", id);
  saveLayout([{ id: "tasks", size: "lg" }], scope);
  updateWidgetPages("member-a", epoch, (value) => ({ ...value, deviceLayouts: true }));
  const result = createWidgetSpace("member-a", epoch, "school", id, ids);
  assert.equal(linkedHomeSpacePage(result, "school")?.id, id);
  for (const mode of [undefined, "phone", "wide"] as const)
    assert.deepEqual(loadLayout(homeWidgetScope("member-a", id, mode)), [
      { id: "tasks", size: "lg" },
    ]);
});
test("previous random-id template pages and custom layouts remain linked", () => {
  const { epoch } = fixture();
  const result = createWidgetSpace("member-a", epoch, "school", "p:previous-random", ids);
  assert.equal(linkedHomeSpacePage(result, "school")?.id, "p:previous-random");
  assert.equal(linkedHomeSpacePage(result, "gym"), undefined);
});
