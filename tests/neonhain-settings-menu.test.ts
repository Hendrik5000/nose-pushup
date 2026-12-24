import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");

test("pause menu prioritizes four groups and keeps the original panels and controls", () => {
  const groups = [...html.matchAll(/<details[^>]*class="city-menu-section city-menu-main"[^>]*>/g)];
  assert.equal(groups.length, 4);
  assert.match(groups[0][0], /id="display-options"/);
  assert.match(groups[1][0], /id="pause-missions"/);
  assert.match(groups[2][0], /id="pause-city"/);
  assert.match(groups[3][0], /id="pause-garage"/);
  const settings = html.slice(groups[0].index, groups[1].index);
  const facePanel = html.indexOf('id="pause-face"');
  assert.ok(facePanel > groups[3].index && facePanel < html.indexOf('id="garage-menu"'));
  assert.match(html, /class="city-menu-section" id="pause-face" name="neonhain-menu"/);
  assert.match(
    html,
    /function closeFaceEditor\(\)\{\s*document.getElementById\("pause-face"\).open=false;\s*removeFacePhoto\(\);/,
  );
  assert.match(html, /stopBasketball\(\);\s*closeFaceEditor\(\);\s*hud.inert = false;/);
  assert.equal((settings.match(/class="settings-subgroup"/g) ?? []).length, 3);
  assert.ok(settings.indexOf('id="quality-select"') < settings.indexOf('id="settings-driving"'));
  assert.ok(settings.indexOf('id="steering-select"') < settings.indexOf('id="settings-driving"'));
  for (const id of [
    "quality-select",
    "steering-select",
    "cockpit-view-select",
    "driving-assist-select",
    "steer-layout-select",
    "touch-side-select",
    "gamepad-bindings",
    "hud-speed-size",
    "hud-map-size",
    "hud-mission-size",
    "graphics-benchmark",
    "district-stream-stat",
    "day-cycle-select",
    "traffic-select",
    "motion-shake",
    "motion-transition",
    "motion-effects",
  ])
    assert.equal((settings.match(new RegExp(`id="${id}"`, "g")) ?? []).length, 1, id);
  for (const id of [
    "home-start-menu",
    "home-furnish-menu",
    "mission-journal",
    "east-region-guide",
    "airport-flight-guide",
    "pier-arcade",
    "mini-golf",
    "street-basket",
    "airport-hangar",
    "airport-trial-guide",
    "story-guide",
    "funkwerk-guide",
    "dock-job-guide",
    "quay-tour-guide",
    "harbor-cruise-guide",
    "mission-guide",
    "places-guide",
    "parking-guide",
    "promenade-guide",
    "service-budget",
    "activity-gear",
    "district-standing",
    "vehicle-collection",
    "garage-menu",
  ])
    assert.equal((html.match(new RegExp(`id="${id}"`, "g")) ?? []).length, 1, id);
});

test("programmatic opening opens parent groups in outer-to-inner order", () => {
  const code = /function openPausePanel\(panel\) \{[\s\S]*?\n {6}\}/.exec(html)?.[0];
  assert.ok(code);
  const opened: string[] = [];
  const overlay = {};
  const mk = (id: string, parentElement: unknown) => ({
    tagName: "DETAILS",
    parentElement,
    set open(value: boolean) {
      if (value) opened.push(id);
    },
  });
  const outer = mk("outer", overlay);
  const inner = mk("inner", { tagName: "DIV", parentElement: outer });
  const panel = mk("panel", inner);
  vm.runInNewContext(`${code}\nopenPausePanel(panel);`, { overlay, panel });
  assert.deepEqual(opened, ["outer", "inner", "panel"]);
  for (const required of [
    "openPausePanel(options)",
    "openPausePanel(homeFurnishMenu)",
    "openPausePanel(garageMenu)",
    "openPausePanel(workshopMenu)",
    "openPausePanel(panel)",
  ])
    assert.ok(html.includes(required), required);
});
