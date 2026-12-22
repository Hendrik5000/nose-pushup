self.addEventListener("push", function (event) {
  if (event.data) {
    const data = event.data.json();
    const options = {
      body: data.body,
      icon: "/alo-icon-192.png",
      badge: "/alo-icon-192.png",
      tag: data.tag || undefined,
      vibrate: [100, 50, 100],
      data: {
        url: data.url || "/",
      },
      actions: data.actions || [],
    };

    event.waitUntil(self.registration.showNotification(data.title, options));
  }
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const data = event.notification.data || {};
  if (data.kind === "alo-incoming-call") {
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    const valid =
      typeof data.ownerId === "string" &&
      uuid.test(data.ownerId) &&
      typeof data.callId === "string" &&
      uuid.test(data.callId) &&
      event.notification.tag === `alo-call-${data.callId}`;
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
              client.postMessage({
                type: "alo-call-notification-action",
                ownerId: data.ownerId,
                callId: data.callId,
                action,
              });
              return;
            } catch {
              // Try a different controlled app window, or reopen the inbox below.
            }
          }
        }
        // If no authenticated app window is running, the user confirms in Alo itself.
        if (clients.openWindow) await clients.openWindow("/postfach");
      })(),
    );
    return;
  }
  const urlToOpen = data.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url === urlToOpen && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    }),
  );
});

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(clients.claim());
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
    a:focus-visible { outline: 2px solid #fff; outline-offset: 4px }
  </style>
</head>
<body>
  <main>
    <p>Alo</p>
    <h1>Keine Verbindung</h1>
    <p>Diese Seite ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuche es erneut.</p>
    <a href="">Erneut versuchen</a>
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
