export const DEFAULT_REMINDER_TIME = "19:00";
export type ReminderPreferences = { enabled: boolean; time: string; hasLegacySetting: boolean };
type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;
const key = (accountId: string, setting: string) => `alo-training-reminder:${accountId}:${setting}`;

export function validReminderTime(time: unknown): time is string {
  return typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function readReminderPreferences(
  storage: ReadStorage,
  accountId: string,
): ReminderPreferences {
  const defaults = { enabled: false, time: DEFAULT_REMINDER_TIME, hasLegacySetting: false };
  if (!accountId) return defaults;
  try {
    const enabled = storage.getItem(key(accountId, "enabled"));
    const time = storage.getItem(key(accountId, "time"));
    return {
      enabled: enabled === "1",
      time: validReminderTime(time) ? time : DEFAULT_REMINDER_TIME,
      // Never silently assign the former browser-wide opt-in to a particular account.
      hasLegacySetting: enabled === null && storage.getItem("np-notify") === "1",
    };
  } catch {
    return defaults;
  }
}
export function writeReminderEnabled(
  storage: WriteStorage,
  accountId: string,
  enabled: boolean,
): void {
  if (!accountId) throw new Error("Kein aktives Alo-Konto");
  storage.setItem(key(accountId, "enabled"), enabled ? "1" : "0");
}
export function writeReminderTime(storage: WriteStorage, accountId: string, time: string): void {
  if (!accountId || !validReminderTime(time)) throw new Error("Ungültige Erinnerungszeit");
  storage.setItem(key(accountId, "time"), time);
}

export function weeklyReminderKey(accountId: string, week: string): string {
  return `np-weekly-notified:${accountId}:${week}`;
}
