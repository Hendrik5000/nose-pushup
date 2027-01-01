import assert from "node:assert/strict";
import { Linking, Share, WebBrowser } from "./emulator-external-navigation.js";

// These calls must be harmless even if future review screens offer an arbitrary
// URL or intent. There is no native browser/chooser dependency in this module.
for (const url of ["https://example.test", "intent:#Intent;end", "mailto:review@example.test"]) {
  await assert.rejects(Linking.openURL(url), /ALO_EMULATOR_EXTERNAL_NAVIGATION_BLOCKED/);
  assert.equal(await Linking.canOpenURL(url), false);
  assert.deepEqual(await WebBrowser.openBrowserAsync(url), { type: "cancel" });
  assert.deepEqual(await WebBrowser.openAuthSessionAsync(url, "alo://callback"), {
    type: "cancel",
  });
}
await assert.rejects(Linking.sendIntent("android.intent.action.VIEW"));
await assert.rejects(Linking.openSettings());
assert.equal(await Linking.getInitialURL(), null);
assert.deepEqual(await Share.share({ message: "Synthetic only" }), {
  action: Share.dismissedAction,
});
for (const boundary of [Linking, Share, WebBrowser]) assert(Object.isFrozen(boundary));
console.log("Offline URL, native intent, browser-auth and share facade passed");
