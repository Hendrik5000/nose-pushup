import assert from "node:assert/strict";
import { decodeDeviceStatus, readDeviceStatus } from "./native-device-check.js";
const good = {
  network: "validated",
  microphone: "denied",
  volume: "configured",
  outputs: ["wired", "device"],
};
assert.deepEqual(decodeDeviceStatus(good), { ...good, outputs: ["device", "wired"] });
for (const v of [
  { ...good, network: "online" },
  { ...good, outputs: ["device", "device"] },
  { ...good, outputs: ["secret-device-name"] },
  { ...good, outputs: [42] },
  { ...good, nickname: "private" },
  { network: "validated", microphone: "denied", volume: "configured" },
]) {
  assert.equal(decodeDeviceStatus(v), null);
}
assert.deepEqual(decodeDeviceStatus({ ...good, outputs: null }).outputs, null);
assert.deepEqual(decodeDeviceStatus({ ...good, outputs: [] }).outputs, []);
assert.equal((await readDeviceStatus(null, () => true)).status, "unsupported");
assert.equal(
  (await readDeviceStatus({ getDeviceStatus: async () => null }, () => true)).status,
  "unavailable",
);
assert.equal(
  (
    await readDeviceStatus(
      {
        getDeviceStatus: async () => {
          throw Error("x");
        },
      },
      () => true,
    )
  ).status,
  "unavailable",
);
assert.equal(
  (await readDeviceStatus({ getDeviceStatus: async () => good }, () => true)).status,
  "ready",
);
let release,
  active = true,
  calls = 0;
const bridge = {
  getDeviceStatus: () => {
    calls++;
    return new Promise((r) => (release = r));
  },
};
const pending = readDeviceStatus(bridge, () => active);
active = false;
release(good);
assert.deepEqual(await pending, { status: "stale", value: null });
assert.deepEqual(await readDeviceStatus(bridge, () => active), { status: "stale", value: null });
assert.equal(calls, 1);
console.log(
  "Native device check strict coarse status, no stale result, unsupported and malformed paths verified",
);
