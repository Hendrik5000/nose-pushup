import { ALARM_WEEK, DEFAULT_ALARM_TIME, isValidAlarmTime } from "./alarm-time.ts";

export const DEFAULT_NATIVE_ALARM = Object.freeze({
  time: DEFAULT_ALARM_TIME,
  days: Object.freeze(ALARM_WEEK.map(({ day }) => day)),
});

export function validNativeAlarmDraft(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    isValidAlarmTime(value.time) &&
    Array.isArray(value.days) &&
    value.days.length >= 1 &&
    value.days.length <= 7 &&
    value.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    new Set(value.days).size === value.days.length
  );
}

export function sameNativeAlarmDraft(a, b) {
  return (
    validNativeAlarmDraft(a) &&
    validNativeAlarmDraft(b) &&
    a.time === b.time &&
    a.days.length === b.days.length &&
    a.days.every((day) => b.days.includes(day))
  );
}

export function alarmDraftWithDay(draft, day) {
  if (!Number.isInteger(day) || day < 0 || day > 6) return draft;
  const days = draft.days.includes(day)
    ? draft.days.filter((d) => d !== day)
    : [...draft.days, day];
  return { ...draft, days: ALARM_WEEK.map((d) => d.day).filter((d) => days.includes(d)) };
}

export function changeAlarmClock(draft, position, delta) {
  if (
    !isValidAlarmTime(draft.time) ||
    ![0, 1].includes(position) ||
    !Number.isInteger(delta) ||
    delta === 0 ||
    Math.abs(delta) > 12
  )
    return draft;
  const parts = draft.time.split(":").map(Number);
  const modulus = position === 0 ? 24 : 60;
  parts[position] = (parts[position] + delta + modulus) % modulus;
  return { ...draft, time: parts.map((value) => String(value).padStart(2, "0")).join(":") };
}

/** Convert a single vertical wheel swipe into a bounded number of clock ticks. */
export function alarmWheelDelta(dx, dy, fontScale = 1) {
  if (
    ![dx, dy, fontScale].every(Number.isFinite) ||
    Math.abs(dy) < 14 ||
    Math.abs(dy) <= Math.abs(dx) * 1.4
  )
    return 0;
  const row = 48 * Math.min(2, Math.max(1, fontScale));
  const steps = Math.min(12, Math.max(1, Math.round(Math.abs(dy) / row)));
  return dy < 0 ? steps : -steps;
}

/** Date weekday Sunday=0 corresponds to java.util.Calendar.SUNDAY=1.
 * No owner, account information, label, personalized content or extra keys enter the system intent.
 */
export function systemAlarmPayload(draft) {
  if (!validNativeAlarmDraft(draft)) return null;
  const [hour, minute] = draft.time.split(":").map(Number);
  return {
    hour,
    minute,
    days: ALARM_WEEK.filter(({ day }) => draft.days.includes(day)).map(({ day }) => day + 1),
  };
}

/** Called only after explicit user confirmation of the displayed snapshot. */
export async function handoffSystemAlarm({ draft, current, identity, owner, bridge }) {
  const payload = systemAlarmPayload(draft);
  if (!payload || !owner || !current() || !bridge) return "stale";
  try {
    if ((await identity()) !== owner || !current() || !bridge.foreground()) return "stale";
    const dispatched = await bridge.openDraft(payload);
    return current() ? (dispatched === true ? "opened" : "failed") : "stale";
  } catch {
    return current() ? "failed" : "stale";
  }
}
