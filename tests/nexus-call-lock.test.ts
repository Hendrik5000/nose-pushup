import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NEXUS_CALLS_ENABLED } from "../src/lib/calls/nexus-call-policy";

const file = (path: string) => readFileSync(path, "utf8");

test("Nexus calls fail closed at provider, media, relay, and push entrypoints", () => {
  assert.equal(NEXUS_CALLS_ENABLED, false);
  assert.match(
    file("src/components/calls/CallProvider.tsx"),
    /if \(!NEXUS_CALLS_ENABLED\)[\s\S]*?return <CallsContext.Provider value=\{DISABLED_CALLS\}>/,
  );
  const browser = file("src/lib/calls/supabase-calls.ts");
  assert.match(browser, /function createBrowserPeer[\s\S]*?if \(!NEXUS_CALLS_ENABLED\) throw/);
  assert.match(
    browser,
    /function getCallMedia[\s\S]*?if \(!NEXUS_CALLS_ENABLED\) return Promise.reject/,
  );
  assert.match(browser, /function callsSupported[\s\S]*?NEXUS_CALLS_ENABLED &&/);
  assert.match(
    file("src/lib/call-start.functions.ts"),
    /if \(!NEXUS_CALLS_ENABLED\)[\s\S]*?status: "unavailable"/,
  );
  const relay = file("src/lib/calls/turn-credentials.functions.ts");
  assert.match(relay, /if \(!NEXUS_CALLS_ENABLED\) return \[\];/);
  assert.match(relay, /if \(!NEXUS_CALLS_ENABLED\) return false;/);
  assert.match(
    file("src/lib/push-notifications.server.ts"),
    /if \(!NEXUS_CALLS_ENABLED && payload.kind === "alo-incoming-call"\) return;/,
  );
  assert.match(file("public/sw.js"), /const NEXUS_CALLS_ENABLED = false;/);
  assert.match(
    file("src/components/CallNetworkCheck.tsx"),
    /if \(!NEXUS_CALLS_ENABLED\)[\s\S]*?title="Nexus-Anrufe" state="Deaktiviert"/,
  );
});
