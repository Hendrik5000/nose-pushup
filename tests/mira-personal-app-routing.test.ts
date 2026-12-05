import assert from "node:assert/strict";
import test from "node:test";

import { getMiraPersonalAppSessionIdFromHash } from "../src/lib/mira-personal-apps";

test("the personal app handoff reads only a bounded app ID from the URL fragment", () => {
  assert.equal(getMiraPersonalAppSessionIdFromHash("#openMiraApp=session-42"), "session-42");
  assert.equal(
    getMiraPersonalAppSessionIdFromHash("#other=ignored&openMiraApp=session%3A42"),
    "session:42",
  );
  assert.equal(getMiraPersonalAppSessionIdFromHash("#unrelated=value"), null);
  assert.equal(getMiraPersonalAppSessionIdFromHash(`#openMiraApp=${"x".repeat(161)}`), null);
});
