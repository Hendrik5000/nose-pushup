const statuses = new Set([
  "unsupported",
  "permission",
  "disabled",
  "channel-disabled",
  "idle",
  "pending",
  "failed",
]);
const channels = new Set(["unknown", "new", "enabled", "disabled"]);
export const REMINDER_MINUTES = [15, 30, 60];
export function normalizeDeviceReminder(raw) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !statuses.has(raw.status) ||
    (raw.channel !== undefined && !channels.has(raw.channel)) ||
    typeof raw.deliveryBlocked !== "boolean" ||
    typeof raw.remainingMs !== "number" ||
    !Number.isFinite(raw.remainingMs) ||
    raw.remainingMs < 0 ||
    raw.remainingMs > 3600000 ||
    (raw.status !== "pending" && (raw.remainingMs !== 0 || raw.deliveryBlocked))
  ) {
    return { status: "failed", remainingMs: 0, deliveryBlocked: false, channel: "unknown" };
  }
  return {
    status: raw.status,
    remainingMs: raw.remainingMs,
    deliveryBlocked: raw.deliveryBlocked,
    channel: raw.channel ?? "unknown",
  };
}
export function reminderChannelSettingsAllowed(view) {
  return (
    !!view &&
    view.status !== "failed" &&
    view.status !== "unsupported" &&
    (view.channel === "enabled" || view.channel === "disabled")
  );
}
export function deviceReminderActions(status) {
  return { schedule: status === "idle", cancel: status === "pending" };
}
export function reminderTimeText(remainingMs) {
  return remainingMs > 0
    ? "Beim letzten Abruf: frühestens in " + Math.ceil(remainingMs / 60000) + " Min."
    : "Fällig; Android kann später zustellen.";
}
