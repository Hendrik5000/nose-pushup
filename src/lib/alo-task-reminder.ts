import type { AloBody } from "./alo-store";

export type TaskReminder =
  { mode: "due" } | { mode: "off" } | { mode: "invalid" } | { mode: "custom"; at: string };

export function readTaskReminder(body: AloBody): TaskReminder {
  const value = body.notificationReminder;
  if (value === undefined) return { mode: "due" };
  if (value === "off") return { mode: "off" };
  if (typeof value === "string") {
    const date = new Date(value);
    if (Number.isFinite(date.getTime()) && date.toISOString() === value)
      return { mode: "custom", at: value };
  }
  return { mode: "invalid" };
}

export function taskReminderTime(body: AloBody): number | null {
  const setting = readTaskReminder(body);
  const raw = setting.mode === "custom" ? setting.at : setting.mode === "due" ? body.due : null;
  const time = typeof raw === "string" ? Date.parse(raw) : NaN;
  return Number.isFinite(time) ? time : null;
}

export function reminderFingerprint(body: AloBody): string {
  return JSON.stringify(body.notificationReminder) ?? "undefined";
}

export function localReminderInput(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function parseLocalReminder(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || localReminderInput(value) !== value) return null;
  return date.toISOString();
}

export function patchTaskReminder(
  body: AloBody,
  expected: string,
  next: string | null,
  now: number,
): AloBody | null {
  if (body.done || reminderFingerprint(body) !== expected) return null;
  if (next === null) {
    const { notificationReminder: _removed, ...rest } = body;
    return rest;
  }
  if (next === "off") return { ...body, notificationReminder: next };
  const setting = readTaskReminder({ notificationReminder: next });
  if (setting.mode !== "custom" || !Number.isFinite(now) || Date.parse(setting.at) <= now)
    return null;
  return { ...body, notificationReminder: setting.at };
}

export type DeviceReminderState =
  "enabled" | "disabled" | "unsupported" | "denied" | "default" | "unavailable";

export function reminderDeviceMessage(state: DeviceReminderState) {
  switch (state) {
    case "enabled":
      return "Gerät freigegeben · Alo muss geöffnet sein.";
    case "disabled":
      return "Gerätehinweise in Alo deaktiviert.";
    case "unsupported":
      return "Dieses Gerät unterstützt keine Browser-Benachrichtigungen.";
    case "denied":
      return "Gerätehinweise in den Browsereinstellungen blockiert.";
    case "default":
      return "Gerätehinweise noch nicht freigegeben.";
    default:
      return "Gerätestatus nicht verfügbar.";
  }
}
