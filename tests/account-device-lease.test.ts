import test from "node:test";
import assert from "node:assert/strict";
import { createAccountDeviceLease } from "../src/lib/account-device-lease";

test("device read and sign-out are bound to the current account and stale replies are discarded", async () => {
  let current = true;
  const calls: [string, Record<string, unknown>][] = [];
  let release: (() => void) | null = null;
  let delay = false;
  const rpc = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    calls.push([name, args]);
    if (delay)
      await new Promise<void>((done) => {
        release = done;
      });
    return (name.includes("read") ? [] : true) as T;
  };
  const lease = createAccountDeviceLease("member-a", () => current, rpc);
  assert.deepEqual(await lease.read(), []);
  assert.equal(await lease.end("device-b"), true);
  assert.deepEqual(calls, [
    ["account_devices_read_for_owner", { p_expected_user: "member-a" }],
    ["account_device_end_for_owner", { p_expected_user: "member-a", p_session: "device-b" }],
  ]);
  current = false;
  await assert.rejects(lease.end("device-b"), /Konto gewechselt/);
  assert.equal(calls.length, 2);
  current = true;
  delay = true;
  const inFlight = lease.read();
  current = false;
  release!();
  await assert.rejects(inFlight, /Konto gewechselt/);
});
