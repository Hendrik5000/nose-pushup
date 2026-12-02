import assert from "node:assert/strict";
import { test } from "node:test";
import { describeUserAgent } from "../src/components/settings/DeviceSessionsSection";

test("Gerätename aus Browserkennung", () => {
  assert.equal(describeUserAgent(null), "Unbekanntes Gerät");
  assert.equal(
    describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1"),
    "Safari auf iPhone/iPad",
  );
  assert.equal(
    describeUserAgent("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120.0 Safari/537.36"),
    "Chrome auf Windows",
  );
});
