import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DEVICE_APPS,
  DEVICE_FOLDERS,
  DEVICE_KEYS,
  DEVICE_SETTINGS,
  DEVICE_TOOLS,
  deviceAllows,
  joinPath,
  parentPath,
  readDispatch,
  readInfo,
  readRows,
  secondsLeft,
  type DevicePermissions,
} from "../src/lib/device-actions";
import { TOOL_POLICIES } from "../gateway/src/policy";

const off: DevicePermissions = {
  status: "keine",
  programme: "keine",
  fenster: "keine",
  eingaben: "keine",
  bildschirm: "keine",
  dateien: "keine",
  einstellungen: "keine",
  audio: "keine",
};

test("the page asks for exactly the permission the gateway checks", () => {
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(TOOL_POLICIES).map(([tool, policy]) => [
        tool,
        [policy.capability, policy.minimumLevel],
      ]),
    ),
    DEVICE_TOOLS,
  );
  assert.equal(deviceAllows({ ...off, dateien: "lesen" }, "dateien.lesen"), true);
  assert.equal(deviceAllows({ ...off, dateien: "lesen" }, "dateien.schreiben"), false);
  assert.equal(
    deviceAllows({ ...off, einstellungen: "steuern" }, "einstellungen.herunterfahren"),
    false,
  );
});

test("every choice on the page is one the server accepts", () => {
  const server = readFileSync("src/lib/mira-device-control.functions.ts", "utf8");
  for (const [value] of [...DEVICE_APPS, ...DEVICE_SETTINGS, ...DEVICE_KEYS, ...DEVICE_FOLDERS])
    assert.ok(server.includes(`"${value}"`), value);
});

test("a list cut off by the device keeps its whole entries", () => {
  assert.deepEqual(readRows('[{"name":"a}"},{"name":"b"}]'), {
    rows: [{ name: "a}" }, { name: "b" }],
    cut: false,
  });
  assert.deepEqual(readRows('[{"name":"a"},{"name":"b}'), { rows: [{ name: "a" }], cut: true });
  assert.deepEqual(readRows('[{"na'), { rows: [], cut: true });
  assert.deepEqual(readRows("[]"), { rows: [], cut: false });
  assert.equal(readRows("Fertig."), null);
  assert.equal(readRows(null), null);
});

test("only an ok from the device counts as done", () => {
  const sent = { dispatched: true, detail: null, reason: null };
  assert.equal(readDispatch({ ...sent, status: "ok", detail: "Geöffnet." }).ok, true);
  assert.match(readDispatch({ ...sent, status: "timeout" }).text, /unbekannt/);
  for (const status of ["timeout", "error", "abgelehnt"])
    assert.equal(readDispatch({ ...sent, status }).ok, false, status);
  assert.match(
    readDispatch({ dispatched: false, detail: null, reason: "geraet-offline" }).text,
    /offline/,
  );
});

test("the state of a device is read from both agents", () => {
  assert.deepEqual(
    readInfo('{"os":"Microsoft Windows 10","machine":"PC","agent":"1","uptimeSeconds":15300}'),
    [
      ["Name", "PC"],
      ["System", "Windows 10"],
      ["Eingeschaltet", "seit 4 Stunden"],
    ],
  );
  assert.deepEqual(readInfo("Android 14; Google Pixel 8; API 34; Akku 80%"), [
    ["Modell", "Google Pixel 8"],
    ["System", "Android 14"],
    ["Akku", "80 %"],
  ]);
  assert.deepEqual(readInfo('{"os":"Micro'), []);
  assert.deepEqual(readInfo("ok"), []);
});

test("paths and the time left stay inside their limits", () => {
  assert.equal(joinPath("", "Fotos"), "Fotos");
  assert.equal(joinPath("Fotos", "2026"), "Fotos/2026");
  assert.equal(parentPath("Fotos/2026"), "Fotos");
  assert.equal(parentPath("Fotos"), "");
  assert.equal(secondsLeft("2026-01-01T00:01:00Z", Date.parse("2026-01-01T00:00:00Z")), 60);
  assert.equal(secondsLeft("2026-01-01T00:00:00Z", Date.parse("2026-01-01T00:01:00Z")), 0);
  assert.equal(secondsLeft("kaputt", 0), 0);
});
