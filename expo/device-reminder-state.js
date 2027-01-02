const statuses = new Set([
  "unsupported",
  "permission",
  "disabled",
  "channel-disabled",
  "idle",
  "pending",
  "failed",
]);
export const REMINDER_MINUTES = [15, 30, 60];
export function normalizeDeviceReminder(raw) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !statuses.has(raw.status) ||
    typeof raw.deliveryBlocked !== "boolean" ||
    typeof raw.remainingMs !== "number" ||
    !Number.isFinite(raw.remainingMs) ||
    raw.remainingMs < 0 ||
    raw.remainingMs > 3600000 ||
    (raw.status !== "pending" && (raw.remainingMs !== 0 || raw.deliveryBlocked))
  ) {
    return { status: "failed", remainingMs: 0, deliveryBlocked: false };
  }
  return { status: raw.status, remainingMs: raw.remainingMs, deliveryBlocked: raw.deliveryBlocked };
}
export function deviceReminderActions(status) {
  return { schedule: status === "idle", cancel: status === "pending" };
}
export function reminderTimeText(remainingMs) {
  return remainingMs > 0
    ? "Beim letzten Abruf: frühestens in " + Math.ceil(remainingMs / 60000) + " Min."
    : "Fällig; Android kann später zustellen.";
}
