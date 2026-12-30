import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
const card = readFileSync("src/components/postfach/PostfachItemCard.tsx", "utf8");

test("notification categories retain readable labels and neutral icons", () => {
  for (const [kind, icon, label] of [
    ["friend_request", "UserPlus", "Freundschaft"],
    ["friend_accepted", "CheckCircle2", "Bestätigung"],
    ["battle_invitation", "Swords", "Battle-Einladung"],
    ["battle_accepted", "CheckCircle2", "Bestätigung"],
    ["missed_call", "PhoneMissed", "Anruf"],
    ["feature_release", "Bell", "Alo-Update"],
  ]) {
    assert.ok(card.includes(`${kind}: { Icon: ${icon}, label: "${label}" }`));
  }
  assert.ok(card.includes('<Icon size={15} aria-hidden="true"'));
  assert.ok(card.includes('<span className="sr-only">{label}</span>'));
});
test("unread indicators and pending state use the existing notification rules", () => {
  assert.ok(card.includes("const unread = isUnread(item);"));
  assert.ok(card.includes("const pending = isActionable(item);"));
  assert.ok(card.includes("{pending && <span>Antwort ausstehend</span>}"));
  assert.ok(card.includes('expired ? "Abgelaufen" : resolution'));
});
test("an invitation action is locked synchronously and a late toast is account-bound", () => {
  const start = page.indexOf("const run = async");
  const end = page.indexOf("const chat = async", start);
  const run = page.slice(start, end);
  assert.ok(run.includes("if (actionLock.current || !owner || getAloOwner() !== owner) return;"));
  assert.ok(run.indexOf("actionLock.current = token") < run.indexOf("await action()"));
  assert.ok(run.includes("getAloOwnerEpoch() === epoch"));
  assert.ok(run.includes("if (message && isCurrent()) toast(message)"));
  assert.ok(run.includes("actionLock.current = null"));
});
