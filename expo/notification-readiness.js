const statuses = new Set([
  "permission",
  "disabled",
  "channel-new",
  "channel-disabled",
  "enabled",
  "unsupported",
  "failed",
]);

export function normalizeNotificationReadiness(value) {
  return statuses.has(value) ? value : "failed";
}

export function notificationActions(status) {
  return {
    request: status === "permission",
    app: ["permission", "disabled", "channel-new", "channel-disabled", "enabled"].includes(status),
    channel: ["channel-disabled", "enabled"].includes(status),
  };
}
