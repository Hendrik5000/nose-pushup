import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const ALARM_SETTINGS_EVENT = "alo-alarm-settings-changed";
export const DEFAULT_ALARM_TIME = "07:00";
export const ALARM_GRACE_MS = 5 * 60 * 1000;

export type AlarmSettings = {
  enabled: boolean;
  time: string;
  /** Weekdays as Date counts them, 0 is Sunday. Without them it rings every day. */
  days?: number[];
  lastTriggeredFor?: string;
  snoozeUntil?: string;
};

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  enabled: false,
  time: DEFAULT_ALARM_TIME,
};

export function isValidAlarmTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Monday first, the way a week is read here. */
export const ALARM_WEEK = [
  { day: 1, short: "Mo", name: "Montag" },
  { day: 2, short: "Di", name: "Dienstag" },
  { day: 3, short: "Mi", name: "Mittwoch" },
  { day: 4, short: "Do", name: "Donnerstag" },
  { day: 5, short: "Fr", name: "Freitag" },
  { day: 6, short: "Sa", name: "Samstag" },
  { day: 0, short: "So", name: "Sonntag" },
] as const;
export const ALL_ALARM_DAYS: readonly number[] = ALARM_WEEK.map(({ day }) => day);
export const ALARM_DAY_SETS = [
  { name: "Jeden Tag", days: ALL_ALARM_DAYS },
  { name: "Mo bis Fr", days: [1, 2, 3, 4, 5] },
  { name: "Wochenende", days: [6, 0] },
] as const;

/** The days in the order of the week. Anything unusable means every day, as before. */
export function alarmDays(settings: { days?: unknown }): number[] {
  const { days } = settings;
  const chosen = Array.isArray(days) ? ALL_ALARM_DAYS.filter((day) => days.includes(day)) : [];
  return chosen.length ? chosen : [...ALL_ALARM_DAYS];
}

export const sameAlarmDays = (one: readonly number[], other: readonly number[]) =>
  one.length === other.length && one.every((day) => other.includes(day));

export function describeAlarmDays(days: readonly number[]): string {
  if (days.length === 7) return "täglich";
  if (sameAlarmDays(days, [1, 2, 3, 4, 5])) return "Montag bis Freitag";
  if (sameAlarmDays(days, [6, 0])) return "am Wochenende";
  const chosen = ALARM_WEEK.filter(({ day }) => days.includes(day));
  return chosen.length === 1 ? `jeden ${chosen[0].name}` : chosen.map((d) => d.short).join(", ");
}

/** When to be in bed for that much sleep. */
export function bedtimeFor(time: string, hours = 8): string {
  const [hour, minute] = time.split(":").map(Number);
  const late = (hour - hours + 24) % 24;
  return `${String(late).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function storageKey(userId: string) {
  return scopedStorageKey("alo-alarm", userId);
}

export function readSavedAlarmSettings(userId: string): AlarmSettings | null {
  if (typeof window === "undefined") return null;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const settings = value as Partial<AlarmSettings>;
    if (!isValidAlarmTime(settings.time)) return null;
    return {
      enabled: settings.enabled === true,
      time: settings.time,
      ...(alarmDays(settings).length < 7 ? { days: alarmDays(settings) } : {}),
      ...(typeof settings.lastTriggeredFor === "string"
        ? { lastTriggeredFor: settings.lastTriggeredFor }
        : {}),
      ...(typeof settings.snoozeUntil === "string" &&
      Number.isFinite(Date.parse(settings.snoozeUntil))
        ? { snoozeUntil: settings.snoozeUntil }
        : {}),
    };
  } catch {
    return null;
  }
}

export function readAlarmSettings(userId: string): AlarmSettings {
  return readSavedAlarmSettings(userId) ?? { ...DEFAULT_ALARM_SETTINGS };
}

export function saveAlarmSettings(userId: string, settings: AlarmSettings) {
  if (typeof window === "undefined") return;
  if (!isValidAlarmTime(settings.time)) throw new Error("Bitte eine gültige Weckzeit wählen.");
  window.localStorage.setItem(storageKey(userId), JSON.stringify(settings));
  window.dispatchEvent(new Event(ALARM_SETTINGS_EVENT));
}

export function localAlarmDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Returns a stable due token only for the scheduled minute or a short resume grace period. */
export function getDueAlarm(settings: AlarmSettings, now: Date): string | null {
  if (!settings.enabled) return null;

  if (settings.snoozeUntil) {
    const snoozeAt = Date.parse(settings.snoozeUntil);
    const snoozeToken = `snooze:${Math.floor(snoozeAt / 60_000)}`;
    const overdue = now.getTime() - snoozeAt;
    if (
      Number.isFinite(snoozeAt) &&
      overdue >= 0 &&
      overdue <= ALARM_GRACE_MS &&
      settings.lastTriggeredFor !== snoozeToken
    ) {
      return snoozeToken;
    }
  }

  if (!alarmDays(settings).includes(now.getDay())) return null;
  const [hours, minutes] = settings.time.split(":").map(Number);
  const scheduled = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0,
  );
  const overdue = now.getTime() - scheduled.getTime();
  const dailyToken = localAlarmDateKey(now);
  return overdue >= 0 && overdue <= ALARM_GRACE_MS && settings.lastTriggeredFor !== dailyToken
    ? dailyToken
    : null;
}

/** How long until then, in the words a clock app would use. Rounded up, so it never says 0. */
export function untilAlarm(next: Date, now = new Date()): string {
  const minutes = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days)
    return ["in", days === 1 ? "1 Tag" : `${days} Tagen`, hours && `${hours} Std.`]
      .filter(Boolean)
      .join(" ");
  return ["in", hours && `${hours} Std.`, (rest || !hours) && `${rest} Min.`]
    .filter(Boolean)
    .join(" ");
}

export function getNextAlarmDate(
  time: string,
  now = new Date(),
  days: readonly number[] = ALL_ALARM_DAYS,
): Date | null {
  if (!isValidAlarmTime(time) || !days.length || !Number.isFinite(now.getTime())) return null;
  const [hours, minutes] = time.split(":").map(Number);
  // Recreate the requested wall-clock time each day: a skipped DST hour must not
  // shift later alarms. No malformed weekday list can make this search endless.
  for (let offset = 0; offset <= 7; offset++) {
    const next = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      hours,
      minutes,
      0,
      0,
    );
    if (days.includes(next.getDay()) && next.getTime() > now.getTime()) return next;
  }
  return null;
}

export type AlarmSky = {
  light: "night" | "dawn" | "day" | "dusk";
  sun: boolean;
  /** Where it stands, in percent of the picture. */
  x: number;
  y: number;
};

/** A picture of the time, not astronomy: the sun is up from six to eight in the evening. */
export function alarmSky(time: string): AlarmSky {
  const [hours, minutes] = (isValidAlarmTime(time) ? time : DEFAULT_ALARM_TIME)
    .split(":")
    .map(Number);
  const now = hours * 60 + minutes;
  const [rise, set] = [6 * 60, 20 * 60];
  const sun = now >= rise && now < set;
  // How much of the day, or of the night, has gone by.
  const gone = sun
    ? (now - rise) / (set - rise)
    : ((now - set + 1440) % 1440) / (1440 - set + rise);
  return {
    light: hours < 5 || hours >= 21 ? "night" : hours < 8 ? "dawn" : hours < 18 ? "day" : "dusk",
    sun,
    x: Math.round(5 + gone * 90),
    y: Math.round(60 - Math.sin(gone * Math.PI) * 50),
  };
}
