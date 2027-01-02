// Fixed, navigation-only launcher destinations. Do not parse arbitrary URLs,
// query parameters, account IDs, action text, or OAuth callbacks.
export const launcherTargets = Object.freeze({
  mira: "Mira",
  nexus: "Nexus",
  training: "Training",
  tools: "Werkzeuge",
});
const urls = Object.fromEntries(
  Object.entries(launcherTargets).map(([id, page]) => [
    "app.lovable.nosypushup://shortcut/" + id,
    page,
  ]),
);
export function nativeLauncherPage(url) {
  return typeof url === "string" && Object.hasOwn(urls, url) ? urls[url] : null;
}

// Receive the cold-start intent at most once, including delayed auth hydration.
// A signed-out result or a later owner switch permanently drops that cold intent.
// Live intents are bound to the current account lease only; never queue them
// across sign-in, sign-out or a different authenticated account.
export function createLauncherRouteReceiver(deliver) {
  let known = false;
  let owner = null;
  let lease = null;
  let coldConsumed = false;
  let pendingCold = null;
  let sequence = 0;
  function issue(page, warm) {
    if (!page || !lease?.current() || lease.owner !== owner) return;
    deliver(Object.freeze({ id: ++sequence, page, owner, epoch: lease.epoch, warm }));
  }
  return {
    account(next) {
      const current = next?.current() ? next : null;
      const nextOwner = current?.owner ?? null;
      if (known && (owner !== nextOwner || lease?.epoch !== current?.epoch)) {
        pendingCold = null;
        coldConsumed = true;
        deliver(null);
      }
      known = true;
      owner = nextOwner;
      lease = current;
      if (!current) {
        pendingCold = null;
        coldConsumed = true;
        return;
      }
      const cold = pendingCold;
      pendingCold = null;
      if (cold) issue(cold, false);
    },
    initial(url) {
      if (coldConsumed) return;
      coldConsumed = true;
      const page = nativeLauncherPage(url);
      if (!known) pendingCold = page;
      else issue(page, false);
    },
    warm(url) {
      const page = nativeLauncherPage(url);
      if (!page) return;
      coldConsumed = true;
      pendingCold = null;
      if (known) issue(page, true);
    },
    close() {
      known = true;
      owner = null;
      lease = null;
      pendingCold = null;
      coldConsumed = true;
    },
  };
}

export function launcherIntentCurrent(intent, account) {
  return (
    !!intent &&
    !!account &&
    typeof account.current === "function" &&
    Number.isSafeInteger(intent.id) &&
    intent.id > 0 &&
    Object.values(launcherTargets).includes(intent.page) &&
    intent.owner === account?.owner &&
    intent.epoch === account.epoch &&
    account.current()
  );
}
// Protect current work. A shortcut is never a request to discard inputs,
// stop a workout, interrupt an active call, or send a message.
export function launcherNavigationMode({ current, target, busy, draft, warm }) {
  if (current === target) return "same";
  if (busy || draft) return "blocked";
  return warm && current !== "Mira" && current !== "Apps" ? "confirm" : "open";
}
