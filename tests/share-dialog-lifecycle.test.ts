import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/components/alo/ContentActions.tsx", "utf8");

test("sharing revalidates the dialog generation and account after asynchronous lookup", () => {
  assert.match(
    source,
    /epoch.current === generation\s*&&\s*getAloOwner\(\) === userId\s*&&\s*getAloOwnerEpoch\(\) === accountEpoch.current/,
  );
  assert.match(
    source,
    /useSyncExternalStore\(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch\)/,
  );
  assert.match(source, /accountEpoch.current = getAloOwnerEpoch\(\)/);
  assert.match(source, /await detectChatMode\(\);\s*if \(!current\(generation\)\) return;/);
  assert.match(source, /await loadRoomsForUser\(userId\);\s*if \(!current\(generation\)\) return;/);
  assert.match(
    source,
    /if \(currentMode !== mode\) \{[\s\S]*?return;\s*\}\s*const posted = await postMessage/,
  );
  assert.match(
    source,
    /const posted = await postMessage[^;]*;\s*if \(!current\(generation\)\) return;/,
  );
});

test("closing and changing the preview invalidate old operations; only one transfer starts", () => {
  assert.match(source, /if \(!next\) \{\s*invalidate\(\)/);
  assert.match(
    source,
    /return invalidate;\s*\}, \[invalidate, userId, ownerEpoch, title, text, source, attachment\?\.data, draftOnly\]\)/,
  );
  assert.match(source, /operation.current !== null/g);
  assert.match(source, /disabled=\{!room \|\| busy \|\| draftBusy\}/);
  assert.match(source, /if \(draftOnly \|\| !room \|\| operation.current !== null/);
});
