import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canSendRemoteCommand, retainRemoteTarget } from "../src/lib/remote-device-selection.ts";
const devices = [{ deviceId: "device-a" }, { deviceId: "device-b" }];
test("device refresh never auto-selects or retains a removed recipient", () => {
  assert.equal(retainRemoteTarget("", devices), "");
  assert.equal(retainRemoteTarget("device-b", devices), "device-b");
  assert.equal(retainRemoteTarget("device-b", [devices[0]]), "");
  assert.equal(retainRemoteTarget("device-a", []), "");
});
test("sending requires explicit currently visible target and confirmed available state", () => {
  const ready = { available: true, loading: false, sending: false };
  assert.equal(canSendRemoteCommand("device-a", devices, ready), true);
  assert.equal(canSendRemoteCommand("", devices, ready), false);
  assert.equal(canSendRemoteCommand("missing", devices, ready), false);
  for (const status of [
    { ...ready, available: false },
    { ...ready, loading: true },
    { ...ready, sending: true },
  ])
    assert.equal(canSendRemoteCommand("device-a", devices, status), false);
});
test("panel hides unavailable controls and keeps explicit device selection, not execution claims", () => {
  const panel = readFileSync(
    new URL("../src/components/alo/RemoteControlPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /setTargetId\(\(current\) => retainRemoteTarget\(current, others\)\)/);
  assert.match(panel, /if \(!canSend \|\| !route\) return;/);
  assert.match(panel, /<option value="">Gerät auswählen<\/option>/);
  assert.match(panel, /\{retainRemoteTarget\(targetId, devices\) &&/);
  assert.match(panel, /disabled=\{!canSend\}/);
  assert.match(panel, /Ausführung noch nicht bestätigt/);
  assert.match(panel, /if \(epoch !== refreshEpoch.current\) return;/);
});
