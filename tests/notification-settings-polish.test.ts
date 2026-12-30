import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/components/NotificationSettings.tsx", "utf8");

test("notification settings retain the existing three independently guarded controls", () => {
  for (const [handler, state] of [
    ["toggleLocal", "enabled"],
    ["togglePush", "pushEnabled"],
    ["toggleTasks", "taskEnabled"],
  ]) {
    assert.match(
      source,
      new RegExp(`onClick=\\{\\(\\) => void ${handler}\\(\\)\\}\\s+aria-pressed=\\{${state}\\}`),
    );
    assert.match(source, new RegExp(`<NotificationToggleState\\s+active=\\{${state}\\}`));
  }
  assert.match(source, /disabled=\{loading \|\| !canChangePush\(pushStatus\)\}/);
});

test("unknown and unavailable states never display a false off switch", () => {
  const visual = source.slice(
    source.indexOf("function NotificationToggleState"),
    source.indexOf("export function NotificationSettings"),
  );
  assert.match(visual, /if \(busy \|\| unavailable\)/);
  assert.match(visual, /Prüft …/);
  assert.match(visual, /Nicht verfügbar/);
  assert.match(visual, /active \? "Ein" : "Aus"/);
  assert.match(visual, /rounded-full/);
  assert.doesNotMatch(visual, /onClick|onChange|supabase/);
  assert.match(source, /busy=\{loading \|\| pushStatus === "checking"\}/);
  assert.match(source, /unavailable=\{!canChangePush\(pushStatus\)\}/);
});

test("reminder time follows its own switch and stays account-bound", () => {
  const local = source.indexOf("Tägliche Erinnerung");
  const time = source.indexOf('aria-label="Erinnerungszeit"');
  const push = source.indexOf(">Push-Nachrichten<");
  assert.ok(local < time && time < push);
  assert.match(source, /if \(localOwnerRef.current !== localOwner \|\| !localOwner\) return;/);
  assert.match(source, /setReminderTime\(localOwner, next\)/);
  assert.match(source, /<CallNetworkCheck \/>/);
});
