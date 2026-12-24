import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const provider = readFileSync("src/components/postfach/PostfachProvider.tsx", "utf8");
const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const refresh = provider.slice(
  provider.indexOf("const refresh = useCallback"),
  provider.indexOf("  useEffect(() => {", provider.indexOf("const refresh = useCallback")),
);

test("last confirmed retrieval is absent initially and assigned only on verified success", () => {
  assert.ok(provider.includes("lastConfirmed: null"));
  const before = refresh.indexOf("const next = await postfachClient.list()");
  const after = refresh.indexOf("if (!(await matchesSession()))", before);
  const stamp = refresh.indexOf("lastConfirmed: new Date().toISOString()");
  assert.ok(before >= 0 && after > before && stamp > after);
  const failure = refresh.slice(refresh.indexOf("catch (error)"));
  assert.doesNotMatch(failure, /lastConfirmed: new Date|setItems\(/);
});

test("refresh checks the active account epoch and retains loaded notifications on failure", () => {
  assert.ok(refresh.includes("getAloOwnerEpoch() === ownerEpoch"));
  assert.ok(refresh.includes("inFlight.current === run"));
  assert.ok(refresh.includes("setSyncStatus((previous) => ({ ...previous, failed: true }))"));
  assert.ok(refresh.includes("checking: false, failed: true"));
  assert.ok(page.includes("Bereits geladene Meldungen können veraltet sein."));
});

test("user can retry an unconfirmed refresh without a fabricated update time", () => {
  assert.ok(page.includes("Noch kein bestätigter Abruf."));
  assert.ok(page.includes("disabled={postfach.syncStatus.checking || postfach.mutationPending}"));
  assert.ok(page.includes("onClick={() => void postfach.refresh()}"));
  assert.ok(page.includes("dateTime={postfach.syncStatus.lastConfirmed}"));
});
