// Global Nexus call pause; keep aligned with src/lib/calls/nexus-call-policy.ts.
const NEXUS_CALLS_ENABLED = false;
const incomingCallActions = new Map();
const callUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Keep this classic worker rule aligned with src/lib/safe-next.ts.
function safeNotificationPath(raw) {
  if (
    typeof raw !== "string" ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    [...raw].some(
      (character) => character.charCodeAt(0) <= 0x1f || character.charCodeAt(0) === 0x7f,
    )
  )
    return "/";
  try {
    const target = new URL(raw, self.location.origin);
    if (target.origin !== self.location.origin || target.pathname.startsWith("//")) return "/";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/";
  }
}
function notificationText(value, fallback, limit) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, limit) : fallback;
}
function validCallNotification(data, tag) {
  return (
    data &&
    data.kind === "alo-incoming-call" &&
    typeof data.ownerId === "string" &&
    callUuid.test(data.ownerId) &&
    typeof data.callId === "string" &&
    callUuid.test(data.callId) &&
    tag === `alo-call-${data.callId}`
  );
}
function sendCallAction(client, data, action) {
  client.postMessage({
    type: "alo-call-notification-action",
    ownerId: data.ownerId,
    callId: data.callId,
    action,
  });
}

self.addEventListener("push", function (event) {
  if (event.data) {
    let data;
    try {
      data = event.data.json();
    } catch {
      return;
    }
    if (!data || typeof data !== "object") return;
    if (!NEXUS_CALLS_ENABLED && data.kind === "alo-incoming-call") return;
    if (validCallNotification(data, data.tag)) {
      event.waitUntil(
        self.registration.showNotification(
          data.title === "Eingehender Sprachanruf" || data.title === "Eingehender Videoanruf"
            ? data.title
            : "Eingehender Alo-Anruf",
          {
            body: "Öffne Alo, um den Anruf anzunehmen.",
            icon: "/alo-icon-192.png",
            badge: "/alo-icon-192.png",
            tag: data.tag,
            data: {
              kind: "alo-incoming-call",
              ownerId: data.ownerId,
              callId: data.callId,
              url: "/postfach",
            },
            actions: [
              { action: "accept", title: "Annehmen" },
              { action: "decline", title: "Ablehnen" },
            ],
          },
        ),
      );
      return;
    }
    if (data.kind === "alo-incoming-call") return;
    const options = {
      body: notificationText(data.body, "Öffne Alo für weitere Informationen.", 180),
      icon: "/alo-icon-192.png",
      badge: "/alo-icon-192.png",
      tag: typeof data.tag === "string" ? data.tag.slice(0, 128) || undefined : undefined,
      vibrate: [100, 50, 100],
      data: {
        url: safeNotificationPath(data.url),
      },
      // Only a validated incoming call may offer privileged actions.
      actions: [],
    };

    event.waitUntil(
      self.registration.showNotification(notificationText(data.title, "Alo", 80), options),
    );
  }
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const data = event.notification.data || {};
  if (data.kind === "alo-incoming-call") {
    if (!NEXUS_CALLS_ENABLED) return;
    const valid = validCallNotification(data, event.notification.tag);
    const action = event.action;
    event.waitUntil(
      (async () => {
        if (valid && (action === "accept" || action === "decline")) {
          // A running authenticated Alo tab re-reads the incoming list and checks the owner.
          // Never put an auto-answer command in a URL or start capture in this worker.
          const windows = await clients.matchAll({ type: "window", includeUncontrolled: false });
          for (const client of windows) {
            if (new URL(client.url).origin !== self.location.origin || !("focus" in client))
              continue;
            try {
              await client.focus();
              sendCallAction(client, data, action);
              return;
            } catch {
              // Try a different controlled app window, or reopen the inbox below.
            }
          }
        }
        // A newly opened page may not have mounted its call listener yet. Store only a short-lived
        // in-memory action for that exact window; the new authenticated tab asks for it on mount.
        if (clients.openWindow) {
          const opened = await clients.openWindow("/postfach");
          if (valid && (action === "accept" || action === "decline") && opened) {
            for (const [id, pending] of incomingCallActions) {
              if (pending.expires < Date.now()) incomingCallActions.delete(id);
            }
            if (incomingCallActions.size >= 20)
              incomingCallActions.delete(incomingCallActions.keys().next().value);
            incomingCallActions.set(opened.id, { data, action, expires: Date.now() + 20000 });
          }
        }
      })(),
    );
    return;
  }
  const urlToOpen = safeNotificationPath(data.url);
  const targetHref = new URL(urlToOpen, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url === targetHref && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    }),
  );
});

self.addEventListener("message", (event) => {
  if (!NEXUS_CALLS_ENABLED) return;
  const request = event.data;
  const source = event.source;
  if (
    !request ||
    request.type !== "alo-call-action-ready" ||
    !source ||
    !source.id ||
    typeof source.url !== "string" ||
    typeof request.ownerId !== "string" ||
    !callUuid.test(request.ownerId)
  )
    return;
  const pending = incomingCallActions.get(source.id);
  if (!pending) return;
  incomingCallActions.delete(source.id);
  if (
    pending.expires < Date.now() ||
    pending.data.ownerId !== request.ownerId ||
    new URL(source.url).origin !== self.location.origin
  )
    return;
  sendCallAction(source, pending.data, pending.action);
});

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await clients.claim();
      if (!NEXUS_CALLS_ENABLED && self.registration.getNotifications) {
        // Clear only old call notifications; ordinary Alo notifications remain untouched.
        try {
          const notifications = await self.registration.getNotifications();
          for (const notification of notifications) {
            if (notification.data?.kind === "alo-incoming-call") notification.close();
          }
        } catch {
          // Browsers may deny access to their notification list.
        }
      }
    })(),
  );
});

const offlineDocument = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>Offline · Alo</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid;
      place-items: center; padding: 1.5rem; background: #000; color: #fff;
      font: 1rem/1.5 system-ui, sans-serif }
    main { width: min(100%, 28rem) }
    h1 { font-size: clamp(1.75rem, 8vw, 2.5rem); line-height: 1.2; margin: .25rem 0 1rem }
    p { color: #c3c3c3; margin: 0 0 1.5rem }
    a { display: inline-flex; min-height: 44px; align-items: center; border-radius: 2rem;
      padding: .5rem 1rem; text-decoration: none; background: #fff; color: #000; font-weight: 600 }
    details { margin: 1rem 0; border-top: 1px solid #525252; padding: 1rem 0 }
    summary, label { cursor: pointer; min-height: 44px }
    label { display: flex; align-items: center; gap: .75rem }
    input { width: 1.5rem; height: 1.5rem; accent-color: white }
    input:checked + span { text-decoration: line-through; color: #bdbdbd }
    :focus-visible { outline: 2px solid #fff; outline-offset: 4px }
  </style>
</head>
<body>
  <main>
    <p>Alo</p>
    <h1>Keine Verbindung</h1>
    <p>Diese Seite ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuche es erneut.</p>
    <a href="">Erneut versuchen</a>
    <details>
      <summary>Offline trainieren · drei Sätze</summary>
      <p>Wähle deine gewohnte Übung und hake die Sätze ab. Nur für diese Ansicht. Beim Neuladen gehen die Haken verloren. Keine Speicherung oder XP.</p>
      <label><input type="checkbox" autocomplete="off"><span>Aufwärmen</span></label>
      <label><input type="checkbox" autocomplete="off"><span>Satz 1</span></label>
      <label><input type="checkbox" autocomplete="off"><span>Satz 2</span></label>
      <label><input type="checkbox" autocomplete="off"><span>Satz 3</span></label>
    </details>
  </main>
</body>
</html>`;

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    !request.headers.get("Accept")?.includes("text/html")
  ) {
    return;
  }

  // Never cache any user-facing or authenticated response. Only replace a failed navigation,
  // not a real 401/403/404/500 server response or an API request.
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(offlineDocument, {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
          },
        }),
    ),
  );
});
