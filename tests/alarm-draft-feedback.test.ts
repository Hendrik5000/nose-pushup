import { untilAlarm } from "../src/lib/alarm";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getAlarmDraftFeedback } from "../src/lib/alarm-draft-feedback.ts";
const saved = { time: "07:00", enabled: true };
test("saved, unchanged settings are not labeled a draft", () => {
  assert.deepEqual(getAlarmDraftFeedback(saved, saved, true), { changed: false, pending: false });
});
test("both time and enable changes remain unsaved until confirmed", () => {
  for (const draft of [
    { ...saved, time: "08:00" },
    { ...saved, enabled: false },
    { ...saved, days: [1, 2] },
  ]) {
    assert.deepEqual(getAlarmDraftFeedback(saved, draft, true), { changed: true, pending: true });
  }
  assert.deepEqual(getAlarmDraftFeedback(saved, saved, false), { changed: false, pending: true });
});
test("discard resets draft only and retains explicit save path", () => {
  const page = readFileSync(
    new URL("../src/routes/_authenticated/alarm.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    page,
    /const discardChanges = \(\) => \{\s*setTime\(settings.time\);\s*setDays\(alarmDays\(settings\)\);\s*setEnabled\(settings.enabled\);\s*setMessage\(""\);\s*\}/,
  );
  assert.match(page, /type="button" className="alo-alarm-discard" onClick=\{discardChanges\}/);
  assert.match(page, /draft.pending \? "Geplant nach dem Speichern" : "Nächste reguläre Weckzeit"/);
  assert.match(page, /<Switch\s+id="alarm-enabled"[\s\S]*?checked=\{enabled\}/);
  assert.match(page, /saveAlarmSettings\(userId, next\)/);
});

test("late preview start is stopped after cancellation and cannot change a newer preview", async () => {
  const { createAlarmPreviewGuard } = await import("../src/lib/alarm-draft-feedback.ts");
  const guard = createAlarmPreviewGuard();
  const stopped: string[] = [];
  const first = guard.begin()!;
  assert.equal(guard.begin(), null);
  let resolve!: (stop: () => void) => void;
  const late = new Promise<() => void>((done) => {
    resolve = done;
  });
  const result = late.then((stop) => guard.accept(first, stop));
  assert.equal(guard.finish(), true);
  const second = guard.begin()!;
  assert.equal(
    guard.accept(second, () => stopped.push("second")),
    true,
  );
  resolve(() => stopped.push("first"));
  assert.equal(await result, false);
  assert.deepEqual(stopped, ["first"]);
  assert.equal(guard.isCurrent(second), true);
  assert.equal(guard.finish(first), false);
  assert.equal(guard.finish(second), true);
  assert.deepEqual(stopped, ["first", "second"]);
  assert.equal(guard.finish(), false);
});

test("cleanup stops once, rejects stale completion and handles an unstarted preview", async () => {
  const { createAlarmPreviewGuard } = await import("../src/lib/alarm-draft-feedback.ts");
  const guard = createAlarmPreviewGuard();
  let stopped = 0;
  const ticket = guard.begin()!;
  assert.equal(guard.finish(), true);
  assert.equal(
    guard.accept(ticket, () => stopped++),
    false,
  );
  assert.equal(guard.finish(ticket), false);
  assert.equal(guard.isActive(), false);
  const current = guard.begin()!;
  assert.equal(
    guard.accept(current, () => stopped++),
    true,
  );
  assert.equal(guard.finish(), true);
  assert.equal(guard.finish(), false);
  assert.equal(stopped, 2);
});

test("page owns its async preview and cancels it on account change or exit", () => {
  const source = readFileSync(
    new URL("../src/routes/_authenticated/alarm.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /return \(\) => \{\s*previewGuard.finish\(\);[\s\S]*?\[userId, previewGuard\]/,
  );
  assert.match(source, /if \(!previewGuard.accept\(ticket, stop\)\) return;/);
  assert.match(source, /if \(!previewGuard.finish\(ticket\)\) return;/);
});

test("The time until the alarm reads like a clock and never says zero", () => {
  const now = new Date(2026, 11, 29, 22, 48, 30);
  const at = (minutes: number) => untilAlarm(new Date(now.getTime() + minutes * 60_000), now);
  assert.equal(at(0.2), "in 1 Min.");
  assert.equal(at(59), "in 59 Min.");
  assert.equal(at(60), "in 1 Std.");
  assert.equal(at(491.5), "in 8 Std. 12 Min.");
  assert.equal(at(24 * 60), "in 1 Tag");
  assert.equal(at(51 * 60 + 5), "in 2 Tagen 3 Std.");
});
