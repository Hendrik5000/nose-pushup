// Lokale Benachrichtigungen (Web Notifications API). Keine Server-Pushes nötig:
// solange die App (auch als installierte Web-App) läuft, erinnert sie ans Training.

import { safeNext } from "./safe-next";
import { decodeVapidPublicKey, isVapidPublicKeyConfigured, validateVapidPublicKey } from "./vapid";
export { VAPID_KEY_CONFIGURATION_ERROR } from "./vapid";

import {
  DEFAULT_REMINDER_TIME,
  readReminderPreferences,
  writeReminderEnabled,
  writeReminderTime,
  type ReminderPreferences,
} from "./reminder-preferences";
export { DEFAULT_REMINDER_TIME };

const LAST_KEY = "np-notify-last";

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

export function getReminderPreferences(userId: string): ReminderPreferences {
  try {
    return readReminderPreferences(window.localStorage, userId);
  } catch {
    return { enabled: false, time: DEFAULT_REMINDER_TIME, hasLegacySetting: false };
  }
}

export function isNotifyEnabled(userId: string) {
  return getReminderPreferences(userId).enabled;
}

export function setNotifyEnabled(userId: string, on: boolean) {
  writeReminderEnabled(window.localStorage, userId, on);
}

export function getReminderTime(userId: string): string {
  return getReminderPreferences(userId).time;
}

export function setReminderTime(userId: string, time: string) {
  writeReminderTime(window.localStorage, userId, time);
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

function configuredVapidPublicKey(): string {
  const env =
    typeof import.meta === "undefined"
      ? undefined
      : (import.meta as { env?: Record<string, string> }).env;
  return env?.VITE_VAPID_PUBLIC_KEY?.trim() ?? "";
}

export function isPushVapidKeyConfigured(): boolean {
  return isVapidPublicKeyConfigured(configuredVapidPublicKey());
}

export async function validateConfiguredPushVapidKey(): Promise<void> {
  await validateVapidPublicKey(configuredVapidPublicKey());
}

export async function subscribeToPush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Push-Benachrichtigungen werden von diesem Browser nicht unterstützt.");
  }

  const applicationServerKey = await validateVapidPublicKey(configuredVapidPublicKey());
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
}

export async function showNotification(title: string, body: string, tag?: string, url?: string) {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  const path = safeNext(url);
  const options: NotificationOptions = {
    body,
    icon: "/favicon.png",
    badge: "/favicon.png",
    ...({ vibrate: [100, 50, 100] } as NotificationOptions),
    data: { url: path },
    ...(tag ? { tag } : {}),
  };
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        const target = new URL(path, window.location.origin);
        if (target.origin !== window.location.origin) return;
        window.focus();
        window.location.assign(target.href);
      } finally {
        notification.close();
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** true, wenn heute schon eine Erinnerung raus ist. */
export function reminderSentToday(userId: string) {
  if (typeof window === "undefined" || !userId) return true;
  return window.localStorage.getItem(`${LAST_KEY}:${userId}`) === todayKey();
}

export function markReminderSent(userId: string) {
  if (typeof window === "undefined" || !userId) return;
  window.localStorage.setItem(`${LAST_KEY}:${userId}`, todayKey());
}

/** true, wenn die eingestellte Uhrzeit heute bereits erreicht ist. */
export function reminderTimeReached(userId: string, time = getReminderTime(userId)) {
  const parts = time.split(":");
  const h = Number(parts[0] ?? 19);
  const m = Number(parts[1] ?? 0);
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}
