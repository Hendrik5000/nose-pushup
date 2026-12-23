import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  readReminderPreferences,
  writeReminderEnabled,
  writeReminderTime,
  validReminderTime,
  weeklyReminderKey,
} from "../src/lib/reminder-preferences.ts";

const store = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

test("a legacy device preference is never silently adopted by either account", () => {
  const s = store();
  s.setItem("np-notify", "1");
  s.setItem("np-notify-time", "06:30");
  for (const id of ["a", "b"]) {
    assert.deepEqual(readReminderPreferences(s, id), {
      enabled: false,
      time: "19:00",
      hasLegacySetting: true,
    });
  }
  writeReminderEnabled(s, "a", true);
  writeReminderTime(s, "a", "07:30");
  assert.deepEqual(readReminderPreferences(s, "a"), {
    enabled: true,
    time: "07:30",
    hasLegacySetting: false,
  });
  assert.deepEqual(readReminderPreferences(s, "b"), {
    enabled: false,
    time: "19:00",
    hasLegacySetting: true,
  });
  writeReminderEnabled(s, "b", false);
  assert.equal(readReminderPreferences(s, "b").hasLegacySetting, false);
  assert.equal(readReminderPreferences(s, "a").enabled, true);
  assert.notEqual(weeklyReminderKey("a", "2026-12-21"), weeklyReminderKey("b", "2026-12-21"));
});
test("invalid time, no account and unavailable storage fail safely", () => {
  const s = store();
  assert.equal(validReminderTime("00:00"), true);
  assert.equal(validReminderTime("23:59"), true);
  for (const time of ["24:00", "09:60", "9:00", "", null])
    assert.equal(validReminderTime(time), false);
  assert.throws(() => writeReminderTime(s, "a", "24:00"));
  assert.throws(() => writeReminderEnabled(s, "", true));
  assert.equal(readReminderPreferences(s, "").enabled, false);
  assert.equal(
    readReminderPreferences(
      {
        getItem: () => {
          throw Error("blocked");
        },
      },
      "a",
    ).enabled,
    false,
  );
});
test("both daily and weekly notification paths use the account preference and verified delivery", () => {
  const reminder = readFileSync("src/hooks/useNotifications.ts", "utf8");
  const weekly = readFileSync("src/components/WeeklyReview.tsx", "utf8");
  const settings = readFileSync("src/components/NotificationSettings.tsx", "utf8");
  assert.match(reminder, /!isNotifyEnabled\(userId\)/);
  assert.match(reminder, /!reminderTimeReached\(userId\)/);
  assert.match(weekly, /WeeklyReviewForAccount key=\{userId\}/);
  assert.match(weekly, /!isNotifyEnabled\(userId\)/);
  assert.match(weekly, /weeklyReminderKey\(userId, mondayOf\(0\)\)/);
  assert.match(weekly, /if \(shown && !cancelled && getAloOwner\(\) === userId\)/);
  assert.match(
    settings,
    /if \(!valid\(\) \|\| error \|\| data.session\?\.user.id !== owner\) return;/,
  );
});
