const assert = require("node:assert/strict");
(async () => {
  const {
    createMiraLiveStatusController,
    getMiraLiveDiagnostic,
    isLiveStatusEnabled,
    requestMiraNotificationPermission,
  } = await import("./native-mira-live-status.js");
  let phase = "ready";
  let calls = [];
  let observed = "standard";
  let permission = true;
  const bridge = {
    showMiraLiveStatus: async (token, state, start) => {
      calls.push(["show", token, state, start]);
      return "posted";
    },
    cancelMiraLiveStatus: async (token) => {
      calls.push(["cancel", token]);
      return true;
    },
    getMiraLiveStatus: async () => observed,
  };
  const make = () =>
    createMiraLiveStatusController({
      bridge,
      token: "test-session-token",
      phase: () => phase,
      permission: async () => permission,
    });
  let c = make();
  assert.equal(await c.update(), "inactive");
  assert.deepEqual(calls, []);
  permission = false;
  assert.equal(await c.start(), "denied");
  assert.deepEqual(calls, []);
  permission = true;
  assert.equal(await c.start(), "posted");
  assert.deepEqual(calls.at(-1), ["show", "test-session-token", "ready", true]);
  phase = "listening";
  await c.update();
  assert.deepEqual(calls.at(-1), ["show", "test-session-token", "listening", false]);
  observed = "promoted";
  assert.equal(await c.inspect(), "promoted");
  phase = "paused";
  await c.update();
  assert.deepEqual(calls.at(-1), ["show", "test-session-token", "paused", false]);
  observed = "paused";
  assert.equal(await c.inspect(), "paused");
  assert(isLiveStatusEnabled("paused"));
  for (const result of [
    "idle",
    "unsupported-version",
    "promotion-off",
    "channel-min",
    "ineligible",
    "standard",
  ]) {
    observed = result;
    assert.equal(await c.inspect(), result);
    assert(isLiveStatusEnabled(result));
  }
  assert.equal(getMiraLiveDiagnostic("standard", "promotion-off").settings, "promotion");
  assert.equal(getMiraLiveDiagnostic("paused", "channel-disabled").settings, "channel");
  assert.equal(getMiraLiveDiagnostic("inactive", "permission").settings, "app");
  assert.match(getMiraLiveDiagnostic("idle", "ready").message, /wartet/);
  assert.match(getMiraLiveDiagnostic("promoted", "ready").message, /tatsächlich/);
  assert.match(
    getMiraLiveDiagnostic("standard", "unsupported-version").readinessMessage,
    /noch nicht/,
  );
  observed = "not-posted";
  assert.equal(await c.inspect(), "dismissed");
  assert.deepEqual(calls.at(-1), ["cancel", "test-session-token"]);
  const count = calls.length;
  phase = "speaking";
  await c.update();
  assert.equal(calls.length, count);
  assert.equal(await c.start(), "posted");
  observed = "channel-disabled";
  assert.equal(await c.inspect(), "channel-disabled");
  assert(!isLiveStatusEnabled("channel-disabled"));
  assert.deepEqual(calls.at(-1), ["cancel", "test-session-token"]);
  const revokedCount = calls.length;
  await c.update();
  assert.equal(calls.length, revokedCount);
  await c.dispose();
  assert.deepEqual(calls.at(-1), ["cancel", "test-session-token"]);
  const before = calls.length;
  await c.update();
  assert.equal(calls.length, before);
  let grant;
  const delayed = createMiraLiveStatusController({
    bridge,
    token: "delayed-session",
    phase: () => phase,
    permission: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  const pending = delayed.start();
  await delayed.dispose();
  grant(true);
  await pending;
  assert.equal(calls.filter((x) => x[0] === "show" && x[1] === "delayed-session").length, 0);
  let owner = true;
  let foreground = true;
  let requests = 0;
  let waits = 0;
  const permissionFlow = {
    current: () => owner,
    foreground: () => foreground,
    version: 36,
    check: async () => true,
    request: async () => {
      requests++;
      return true;
    },
    wait: async () => {
      waits++;
      foreground = true;
    },
  };
  assert.equal(await requestMiraNotificationPermission(permissionFlow), true);
  assert.equal(requests, 0);
  assert.equal(waits, 0);
  assert.equal(
    await requestMiraNotificationPermission({
      ...permissionFlow,
      check: async () => {
        foreground = false;
        return true;
      },
    }),
    false,
  );
  assert.equal(requests, 0);
  assert.equal(waits, 0);
  foreground = true;
  assert.equal(
    await requestMiraNotificationPermission({
      ...permissionFlow,
      check: async () => {
        foreground = false;
        return false;
      },
    }),
    false,
  );
  assert.equal(requests, 0);
  foreground = true;
  assert.equal(
    await requestMiraNotificationPermission({
      ...permissionFlow,
      check: async () => false,
      request: async () => {
        requests++;
        foreground = false;
        return true;
      },
    }),
    true,
  );
  assert.equal(requests, 1);
  assert.equal(waits, 1);
  assert.equal(
    await requestMiraNotificationPermission({
      ...permissionFlow,
      check: async () => {
        owner = false;
        return false;
      },
    }),
    false,
  );
  assert.equal(requests, 1);
  owner = true;
  assert.equal(
    await requestMiraNotificationPermission({
      ...permissionFlow,
      check: async () => false,
      request: async () => {
        owner = false;
        foreground = false;
        return true;
      },
    }),
    false,
  );
  assert.equal(waits, 1);
  console.log(
    "Mira Live opt-in, denial, active/paused state, dismissal, re-opt-in, disposal and stale permission: passed",
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
