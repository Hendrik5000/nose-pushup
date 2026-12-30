import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { notificationPermissionStatus } from "../src/lib/notification-permission-status";

test("device permission labels distinguish all five states", () => {
  assert.equal(notificationPermissionStatus("granted").label, "Erlaubt");
  assert.equal(notificationPermissionStatus("denied").label, "Blockiert");
  assert.equal(notificationPermissionStatus("default").label, "Noch nicht erlaubt");
  assert.equal(notificationPermissionStatus("unsupported").label, "Hier nicht möglich");
  assert.equal(notificationPermissionStatus("checking").label, "Wird geprüft …");
  assert.match(notificationPermissionStatus("denied").hint, /Website-Einstellungen/);
  assert.match(notificationPermissionStatus("granted").hint, /wählst du hier unten/);
});

test("returning from browser settings refreshes permission without prompting", () => {
  const component = readFileSync("src/components/NotificationSettings.tsx", "utf8");
  const focus = component.slice(
    component.indexOf("const onFocus ="),
    component.indexOf('window.addEventListener("focus", onFocus)'),
  );
  assert.match(focus, /setPermission\(notificationPermission\(\)\)/);
  assert.match(focus, /document.visibilityState === "visible"/);
  assert.doesNotMatch(focus, /requestNotificationPermission/);
  assert.match(component, /removeEventListener\("visibilitychange", onVisibilityChange\)/);
});

test("each activation reads the permission result only while its operation is still valid", () => {
  const component = readFileSync("src/components/NotificationSettings.tsx", "utf8");
  assert.equal(
    (
      component.match(
        /await requestNotificationPermission\(\);\s*if \(!valid\(\)\) return;\s*setPermission\(perm\)/g,
      ) ?? []
    ).length,
    3,
  );
  assert.match(component, /role="status"[\s\S]*?Browser-Berechtigung/);
});
