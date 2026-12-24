import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
const extract = (start: string, end: string) => {
  const a = html.indexOf(start);
  const b = html.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return html.slice(a, b);
};
const code = [
  extract("      function joystickAxes(", "      function paintLandscapeStick("),
  extract("      const IDLE_GAMEPAD", "      let gamepadInput"),
  extract("      const DEFAULT_GAMEPAD_BUTTONS", "      function remapGamepadButton("),
  extract("      function readStandardGamepad(", "      // Local diagnostic only"),
  extract("      function standardGamepadCheck(", "      const gamepadCheck ="),
].join("\n");
const { check, read } = vm.runInNewContext(
  `${code}\n({check:standardGamepadCheck,read:readStandardGamepad})`,
);
const pad = (
  mapping = "standard",
  buttons: Array<{ pressed?: boolean; value?: number }> = [],
  axes: number[] = [0, 0],
) => ({ mapping, connected: true, index: 0, buttons, axes });

test("controller diagnosis distinguishes no controller, unknown mapping and a supported pad", () => {
  assert.equal(check([]).state, "missing");
  assert.equal(check([{ ...pad(), connected: false }]).state, "missing");
  assert.equal(check([pad("")]).state, "unmapped");
  assert.equal(check([pad(""), pad()]).state, "standard");
});
test("diagnosis uses the actual gameplay trigger value and dead zones, not a guessed mapping", () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[7] = { pressed: true, value: 0 };
  buttons[6] = { pressed: true, value: 1 };
  const source = pad("standard", buttons, [0.05, 0]);
  assert.equal(check([source]).inputs.gas, false);
  assert.equal(check([source]).inputs.brake, true);
  assert.equal(check([source]).inputs.stick, false);
  assert.equal(read(source).gas, 0);
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(check([source]).inputs.gas, true);
  assert.equal(read(source).gas, 1);
});
test("physical face buttons and Switch positions are shown, only standard input is accepted", () => {
  const source = pad(
    "standard",
    [{ pressed: true }, { pressed: false }, { pressed: true }, { pressed: false }],
    [0.8, 0],
  );
  const result = check([source]);
  assert.equal(result.inputs.stick, true);
  assert.equal(result.inputs.bottom, true);
  assert.equal(result.inputs.right, false);
  assert.equal(result.inputs.left, true);
  assert.equal(result.inputs.top, false);
  assert.match(html, /Taste unten · Switch B/);
  assert.match(html, /Taste rechts · Switch A/);
  assert.match(html, /Taste links · Switch Y/);
  assert.match(html, /Taste oben · Switch X/);
});
