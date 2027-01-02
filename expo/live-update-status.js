const statuses = new Set([
  "unsupported",
  "notifications-off",
  "promotion-off",
  "channel-min",
  "ready",
  "not-posted",
  "promoted",
  "ineligible",
  "standard",
  "failed",
]);
export function normalizeLiveUpdateStatus(value) {
  return statuses.has(value) ? value : "failed";
}
export function liveUpdateSettingsAllowed(value) {
  return normalizeLiveUpdateStatus(value) === "promotion-off";
}
export const liveUpdateMessages = {
  unsupported:
    "Hervorgehobene Android Live Updates sind auf diesem Gerät nicht verfügbar. Normale Benachrichtigungen bleiben möglich.",
  "notifications-off": "Android-Benachrichtigungen sind nicht erlaubt.",
  "promotion-off":
    "Hervorgehobene Live Updates sind in Android nicht erlaubt. Ein normaler Live-Timer bleibt möglich.",
  "channel-min":
    "Der Timer-Kanal ist aus oder zu niedrig priorisiert für hervorgehobene Live Updates.",
  ready:
    "Android erlaubt hervorgehobene Live Updates. Die tatsächliche Anzeige entscheidet dein Gerät.",
  "not-posted": "Android meldet gerade keine aktive Timer-Benachrichtigung.",
  promoted: "Android meldet den laufenden Timer als hervorgehobenes Live Update.",
  ineligible:
    "Android meldet, dass der laufende Timer nicht als Live Update geeignet ist. Normale Benachrichtigung als Alternative.",
  standard: "Android meldet den laufenden Timer aktuell als normale Benachrichtigung.",
  failed: "Android-Live-Update-Status konnte nicht geprüft werden.",
};
