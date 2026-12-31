import { isUuid } from "../friends/rpc";
import type { IncomingCall } from "./calls-client";
import { NEXUS_CALLS_ENABLED } from "./nexus-call-policy";

export const CALL_NOTIFICATION_KIND = "alo-incoming-call";
export const CALL_NOTIFICATION_ACTION = "alo-call-notification-action";
export type CallNotificationAction = {
  type: typeof CALL_NOTIFICATION_ACTION;
  ownerId: string;
  callId: string;
  action: "accept" | "decline";
};

export function parseCallNotificationAction(value: unknown): CallNotificationAction | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Partial<CallNotificationAction>;
  if (
    data.type !== CALL_NOTIFICATION_ACTION ||
    !isUuid(data.ownerId) ||
    !isUuid(data.callId) ||
    (data.action !== "accept" && data.action !== "decline")
  )
    return null;
  return {
    type: CALL_NOTIFICATION_ACTION,
    ownerId: data.ownerId,
    callId: data.callId,
    action: data.action,
  };
}

export function incomingCallNotificationTag(callId: string): string {
  return `alo-call-${callId}`;
}

export function incomingCallNotificationOptions(call: IncomingCall, ownerId: string) {
  if (!isUuid(call.callId) || !isUuid(ownerId)) return null;
  return {
    title: call.kind === "video" ? "Eingehender Videoanruf" : "Eingehender Sprachanruf",
    options: {
      body: call.callerName || "Alo-Anruf",
      tag: incomingCallNotificationTag(call.callId),
      icon: "/alo-icon-192.png",
      badge: "/alo-icon-192.png",
      data: { kind: CALL_NOTIFICATION_KIND, ownerId, callId: call.callId, url: "/postfach" },
      actions: [
        { action: "accept", title: "Annehmen" },
        { action: "decline", title: "Ablehnen" },
      ],
    },
  };
}

export async function showIncomingCallNotification(
  call: IncomingCall,
  ownerId: string,
): Promise<boolean> {
  if (!NEXUS_CALLS_ENABLED) return false;
  const descriptor = incomingCallNotificationOptions(call, ownerId);
  if (
    !descriptor ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted" ||
    !("serviceWorker" in navigator)
  )
    return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) return false;
    const existing = await registration.getNotifications({ tag: descriptor.options.tag });
    if (existing.length === 0)
      await registration.showNotification(descriptor.title, descriptor.options);
    return true;
  } catch {
    return false;
  }
}

export async function closeIncomingCallNotification(callId: string): Promise<void> {
  if (!isUuid(callId) || typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const notifications = await registration?.getNotifications({
      tag: incomingCallNotificationTag(callId),
    });
    notifications?.forEach((notification) => notification.close());
  } catch {
    // No notification is more important than leaving the actual call usable.
  }
}
