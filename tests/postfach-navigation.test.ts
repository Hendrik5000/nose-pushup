import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const provider = readFileSync("src/components/postfach/PostfachProvider.tsx", "utf8");

test("direct-message navigation is restricted to the known supported types and owner epoch", () => {
  const part = page.slice(page.indexOf("const chat = async"), page.indexOf("const header ="));
  assert.ok(part.includes('item.kind !== "friend_accepted" && item.kind !== "missed_call"'));
  assert.ok(part.includes("epoch === getAloOwnerEpoch()"));
  assert.ok(part.indexOf("chatLock.current = true") < part.indexOf("await openCloudDm("));
  assert.ok(part.indexOf("if (!valid()) return;") > part.indexOf("await openCloudDm("));
  assert.ok(part.indexOf("if (!valid()) return;") < part.indexOf("await navigate("));
  assert.ok(
    part.includes('if (valid()) toast("Die Direktnachricht konnte nicht geöffnet werden.")'),
  );
});

test("battle destination requires current account and a successful lookup", () => {
  const scope = provider.slice(
    provider.indexOf("const navigationScope"),
    provider.indexOf("const announce"),
  );
  assert.ok(scope.includes("getAloOwnerEpoch() === ownerEpoch"));
  assert.ok(scope.includes("epoch.current === mountedEpoch"));
  assert.ok(scope.includes("currentAccount()"));
  assert.ok(scope.indexOf("if (!valid()) return") < scope.indexOf("await battleInvitationClient"));
  assert.ok(
    scope.lastIndexOf("if (!valid()) return") > scope.indexOf("await battleInvitationClient"),
  );
  assert.ok(scope.indexOf("if (!battle)") < scope.indexOf("await navigate("));
});

test("old notification clicks and late invitation responses cannot navigate", () => {
  assert.ok(provider.includes("void openBattleById(battleId, from).then"));
  assert.ok(provider.includes("if (failure && valid()) toast(failure)"));
  assert.ok(provider.includes("if (!valid() || cancelled) return;"));
  const part = provider.slice(
    provider.indexOf("const respondBattle"),
    provider.indexOf("const openBattle =", provider.indexOf("const respondBattle")),
  );
  assert.ok(part.indexOf("if (!valid()) return") < part.indexOf("await battleInvitationClient"));
  assert.ok(
    part.lastIndexOf("if (!valid()) return", part.indexOf("await openBattleById(")) >
      part.indexOf("await refresh()"),
  );
});
