import assert from "node:assert/strict";
import test from "node:test";
import {
  alarmSky,
  DEFAULT_ALARM_SETTINGS,
  getDueAlarm,
  getNextAlarmDate,
  isValidAlarmTime,
  localAlarmDateKey,
} from "../src/lib/alarm";

test("accepts valid 24-hour alarm times only", () => {
  assert.equal(isValidAlarmTime("00:00"), true);
  assert.equal(isValidAlarmTime("23:59"), true);
  assert.equal(isValidAlarmTime("24:00"), false);
  assert.equal(isValidAlarmTime("7:05"), false);
  assert.equal(isValidAlarmTime(null), false);
});

test("daily alarm is due once inside its short resume grace period", () => {
  const now = new Date(2026, 0, 12, 7, 3, 0);
  const settings = { ...DEFAULT_ALARM_SETTINGS, time: "07:00", enabled: true };
  assert.equal(getDueAlarm(settings, now), localAlarmDateKey(now));
  assert.equal(getDueAlarm({ ...settings, lastTriggeredFor: localAlarmDateKey(now) }, now), null);
  assert.equal(getDueAlarm(settings, new Date(2026, 0, 12, 6, 59, 59)), null);
  assert.equal(getDueAlarm(settings, new Date(2026, 0, 12, 7, 6, 0)), null);
});

test("disabled alarm is never due", () => {
  assert.equal(
    getDueAlarm({ ...DEFAULT_ALARM_SETTINGS, time: "07:00" }, new Date(2026, 0, 12, 7, 0)),
    null,
  );
});

test("muting today's ring keeps the daily alarm active for tomorrow; disabling stops recurrence", () => {
  const settings = { ...DEFAULT_ALARM_SETTINGS, time: "07:00", enabled: true };
  const today = new Date(2026, 0, 12, 7, 0);
  const todayToken = getDueAlarm(settings, today);
  assert.equal(todayToken, localAlarmDateKey(today));

  // The monitor records today's occurrence before the user mutes its sound.
  const muted = { ...settings, lastTriggeredFor: todayToken! };
  assert.equal(muted.enabled, true);
  const tomorrow = new Date(2026, 0, 13, 7, 0);
  assert.equal(getDueAlarm(muted, tomorrow), localAlarmDateKey(tomorrow));
  assert.equal(getDueAlarm({ ...muted, enabled: false }, tomorrow), null);
});

test("snooze alarm is due once and expires after the grace period", () => {
  const snooze = new Date(2026, 0, 12, 7, 5, 0);
  const settings = {
    ...DEFAULT_ALARM_SETTINGS,
    enabled: true,
    time: "07:00",
    snoozeUntil: snooze.toISOString(),
  };
  const token = `snooze:${Math.floor(snooze.getTime() / 60_000)}`;
  assert.equal(getDueAlarm(settings, new Date(2026, 0, 12, 7, 5, 1)), token);
  assert.equal(
    getDueAlarm({ ...settings, lastTriggeredFor: token }, new Date(2026, 0, 12, 7, 5, 1)),
    null,
  );
  assert.equal(getDueAlarm(settings, new Date(2026, 0, 12, 7, 11, 0)), null);
});

test("next alarm uses today when still ahead, otherwise tomorrow", () => {
  const now = new Date(2026, 0, 12, 6, 59, 0);
  const next = getNextAlarmDate("07:00", now);
  assert.ok(next);
  assert.equal(next.getDate(), 12);
  assert.equal(next.getHours(), 7);
  const tomorrow = getNextAlarmDate("06:00", now);
  assert.ok(tomorrow);
  assert.equal(tomorrow.getDate(), 13);
  assert.equal(getNextAlarmDate("bad", now), null);
});

test("the sky follows the clock and stays inside the picture", () => {
  assert.equal(alarmSky("03:00").light, "night");
  assert.equal(alarmSky("07:00").light, "dawn");
  assert.equal(alarmSky("12:00").light, "day");
  assert.equal(alarmSky("19:30").light, "dusk");
  assert.equal(alarmSky("05:59").sun, false);
  assert.equal(alarmSky("06:00").sun, true);
  assert.deepEqual(alarmSky("bad"), alarmSky("07:00"));
  for (let hour = 0; hour < 24; hour += 1) {
    const { x, y } = alarmSky(`${String(hour).padStart(2, "0")}:30`);
    assert.ok(x >= 5 && x <= 95 && y >= 10 && y <= 60, `${hour}: ${x}/${y}`);
  }
});
