import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  activeNotificationHint,
  type DeviceNotificationPermission,
} from "../src/lib/notification-permission-status.ts";

test("enabled preferences are not mistaken for permission or confirmed delivery", () => {
  const permissions: DeviceNotificationPermission[] = [
    "granted",
    "denied",
    "default",
    "unsupported",
    "checking",
  ];
  for (const permission of permissions) {
    for (const channel of ["local", "push"] as const) {
      assert.equal(activeNotificationHint(permission, false, channel), null);
      const hint = activeNotificationHint(permission, true, channel);
      assert.ok(hint);
      if (permission === "denied") assert.match(hint, /blockiert/);
      if (permission === "default") assert.match(hint, /fehlt/);
      if (permission === "unsupported") assert.match(hint, /nicht verfügbar/);
      if (permission === "checking") assert.match(hint, /wird geprüft/);
    }
  }
  assert.match(activeNotificationHint("granted", true, "local") ?? "", /solange Alo läuft/);
  assert.match(activeNotificationHint("granted", true, "push") ?? "", /Zustellung nicht bestätigt/);
});

test("all three channels use current permission and recheck never asks for permission", () => {
  const component = readFileSync("src/components/NotificationSettings.tsx", "utf8");
  assert.match(
    component,
    /activeNotificationHint\(permission, Boolean\(localOwner && enabled\), "local"\)/,
  );
  assert.match(
    component,
    /activeNotificationHint\(permission, Boolean\(taskOwner && taskEnabled\), "local"\)/,
  );
  assert.match(component, /activeNotificationHint\(permission, pushEnabled, "push"\)/);
  assert.match(component, /refreshStatus\.current = onFocus/);
  assert.match(component, /refreshStatus\.current = null/);
  assert.match(component, /onClick=\{\(\) => refreshStatus\.current\?\.\(\)\}/);
  const focus = component.slice(
    component.indexOf("const onFocus ="),
    component.indexOf("const onVisibilityChange ="),
  );
  assert.match(focus, /setPermission\(notificationPermission\(\)\)/);
  assert.match(focus, /if \(!pending.current\) refresh\(\)/);
  assert.doesNotMatch(focus, /requestNotificationPermission|subscribeToPush|setNotifyEnabled/);
});
