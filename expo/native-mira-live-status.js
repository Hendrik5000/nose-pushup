const phases = new Set(["listening", "thinking", "speaking", "ready", "paused"]);
const liveStatuses = new Set([
  "posted",
  "promoted",
  "standard",
  "paused",
  "idle",
  "unsupported-version",
  "channel-min",
  "promotion-off",
  "ineligible",
]);
export const isLiveStatusEnabled = (status) => liveStatuses.has(status);
export const terminalMiraLiveStatuses = new Set([
  "not-posted",
  "expired",
  "permission",
  "notifications-off",
  "channel-disabled",
  "unsupported",
  "failed",
]);

const readinessMessages = {
  permission: "Android-Benachrichtigungsrecht fehlt.",
  "notifications-off": "Alo-Benachrichtigungen sind in Android deaktiviert.",
  "channel-disabled": "Der Benachrichtigungskanal Mira Live ist deaktiviert.",
  "channel-min":
    "Der Mira-Live-Kanal ist zu stark eingeschränkt. Er braucht mindestens die Stufe Niedrig.",
  "unsupported-version":
    "Dieses Android unterstützt die standardisierte Live-Update-Schnittstelle noch nicht. Normale Benachrichtigungen sind möglich.",
  "promotion-off": "Android erlaubt Alo derzeit keine hervorgehobenen Live-Updates.",
  "channel-new": "Android erlaubt Live-Updates; der Mira-Live-Kanal entsteht beim ersten Anzeigen.",
  ready: "Android erlaubt die Anfrage für hervorgehobene Live-Updates.",
  unsupported: "Die Android-Live-Status-Schnittstelle ist hier nicht verfügbar.",
  failed: "Android-Status konnte nicht gelesen werden.",
};
const statusMessages = {
  promoted:
    "Android hat diesen Live-Status tatsächlich hervorgehoben. Die Now Bar entscheidet Samsung.",
  standard:
    "Android hat die Anfrage erhalten, zeigt aber bislang nur eine normale Benachrichtigung.",
  ineligible: "Android hat diese Benachrichtigung nicht als geeigneten Live-Update-Typ erkannt.",
  paused: "Sprachdialog pausiert: nur normale Benachrichtigung, kein Hintergrundmikrofon.",
  idle: "Mira wartet: nur laufendes Zuhören, Antworten und Sprechen können ein Live-Update anfordern.",
  dismissed:
    "Die Anzeige ist ausgelaufen oder wurde ausgeblendet. Sie wird nicht automatisch erneut angezeigt.",
  expired: "Die Anzeige ist nach zehn Minuten abgelaufen.",
  denied: "Benachrichtigungsrecht oder Kanal deaktiviert.",
  posted: "Android-Benachrichtigung angefordert; Gerätestatus wird geprüft.",
  inactive: "Anzeige aus. Nur für diesen Dialog, maximal zehn Minuten und ohne Gesprächsinhalt.",
};
export function getMiraLiveDiagnostic(status, readiness) {
  const message =
    statusMessages[status] ||
    readinessMessages[status] ||
    "Der Status konnte nicht angezeigt werden. Das Sprachgespräch bleibt davon unberührt.";
  const settings =
    readiness === "permission" || readiness === "notifications-off"
      ? "app"
      : ["channel-disabled", "channel-min"].includes(readiness)
        ? "channel"
        : ["promotion-off", "ready", "channel-new"].includes(readiness)
          ? "promotion"
          : "app";
  return {
    message,
    readinessMessage: readinessMessages[readiness] || "Android-Status wird geprüft …",
    settings,
  };
}

// The only allowed wait for foreground is after this explicit OS permission prompt.
export async function requestMiraNotificationPermission({
  current,
  foreground,
  version,
  check,
  request,
  wait,
}) {
  if (!current() || !foreground()) return false;
  if (version < 33) return true;
  const alreadyGranted = await check();
  // A grant check is not a permission dialog. Never turn ordinary backgrounding
  // or an owner switch into a delayed notification posting.
  if (!current() || !foreground()) return false;
  if (alreadyGranted) return true;
  const granted = await request();
  if (!granted) return false;
  for (let attempt = 0; attempt < 20; attempt++) {
    if (!current()) return false;
    if (foreground()) return true;
    await wait();
  }
  return false;
}

// Serialize native posts/cancellation; stale permission completion never posts after disposal.
export function createMiraLiveStatusController({ bridge, token, permission, phase }) {
  let enabled = false;
  let disposed = false;
  let generation = 0;
  let status = "inactive";
  let queue = Promise.resolve();
  function serial(fn) {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  }
  async function post(start = false) {
    if (!enabled || disposed) return status;
    const current = phase();
    try {
      const result = await bridge.showMiraLiveStatus(
        token,
        phases.has(current) ? current : "ready",
        start,
      );
      if (enabled && !disposed) {
        status = result;
        if (result !== "posted") {
          enabled = false;
          await bridge.cancelMiraLiveStatus(token);
        }
      }
      return status;
    } catch {
      enabled = false;
      status = "failed";
      try {
        await bridge.cancelMiraLiveStatus(token);
      } catch {}
      return status;
    }
  }
  async function start() {
    const attempt = ++generation;
    if (disposed || enabled) return status;
    try {
      const granted = await permission();
      if (disposed || attempt !== generation) return status;
      if (!granted) return (status = "denied");
      enabled = true;
      return serial(() => post(true));
    } catch {
      return (status = "failed");
    }
  }
  function stop() {
    ++generation;
    enabled = false;
    status = "inactive";
    return serial(async () => {
      try {
        await bridge.cancelMiraLiveStatus(token);
      } catch {}
      return status;
    });
  }
  function inspect() {
    return serial(async () => {
      if (!enabled || disposed) return status;
      try {
        const observed = await bridge.getMiraLiveStatus(token);
        if (!enabled || disposed) return status;
        if (terminalMiraLiveStatuses.has(observed)) {
          enabled = false;
          status = observed === "not-posted" ? "dismissed" : observed;
          await bridge.cancelMiraLiveStatus(token);
        } else if (isLiveStatusEnabled(observed)) status = observed;
      } catch {}
      return status;
    });
  }
  return {
    start,
    stop,
    update: () => serial(() => post(false)),
    inspect,
    dispose: () => {
      disposed = true;
      return stop();
    },
  };
}
