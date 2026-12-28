import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { aloAppLinkTarget } from "../src/hooks/useAloAppLink";
import { displayedPathname } from "../src/hooks/useDisplayedPage";
import { installPageTransitions } from "../src/lib/alo-page-transition";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const globals = globalThis as Record<string, unknown>;
const original = {
  document: globals.document,
  CSS: globals.CSS,
  window: globals.window,
};
afterEach(() => Object.assign(globals, original));

function click(
  href: string,
  change: Record<string, unknown> = {},
  link: { target?: string; download?: boolean } = {},
) {
  return aloAppLinkTarget(
    {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      currentTarget: {
        href,
        target: link.target ?? "",
        hasAttribute: (name: string) => name === "download" && Boolean(link.download),
      },
      ...change,
    },
    { origin: "https://alo.example", pathname: "/ai" },
  );
}

test("a plain click on an Alo address changes the page without loading the app again", () => {
  assert.equal(click("https://alo.example/chat"), "/chat");
  assert.equal(
    click("https://alo.example/games?game=neonhain-city-drive"),
    "/games?game=neonhain-city-drive",
  );
  assert.equal(
    click("https://alo.example/admin#admin-leitstelle-title"),
    "/admin#admin-leitstelle-title",
  );
});

test("everything else stays with the browser", () => {
  for (const key of ["metaKey", "ctrlKey", "shiftKey", "altKey", "defaultPrevented"])
    assert.equal(click("https://alo.example/chat", { [key]: true }), null, key);
  assert.equal(click("https://alo.example/chat", { button: 1 }), null);
  assert.equal(click("https://alo.example/chat", {}, { target: "_blank" }), null);
  assert.equal(click("https://alo.example/chat", {}, { download: true }), null);
  assert.equal(click("https://example.com/chat"), null);
  // Pages listen to the browser's own hashchange for jumps within themselves.
  assert.equal(click("https://alo.example/ai#mira-memory"), null);
});

test("layout follows the page on screen, not the one that is still loading", () => {
  const root = { routeId: "__root__", pathname: "/", search: {} };
  const page = { routeId: "/_authenticated/ai", pathname: "/ai", search: {} };
  assert.equal(
    displayedPathname({ matches: [root, page], location: { pathname: "/chat" } }),
    "/ai",
  );
  assert.equal(displayedPathname({ matches: [root], location: { pathname: "/nope" } }), "/nope");
  assert.equal(displayedPathname({ matches: [], location: { pathname: "/ai" } }), "/ai");
  const route = read("routes/_authenticated/route.tsx");
  assert.match(route, /const pathname = useDisplayedPathname\(\);/);
  // A page that failed must not leave its error behind on the next one.
  assert.match(route, /<AloErrorBoundary key=\{pathname\} section="Diese Seite">/);
  assert.match(read("routes/__root.tsx"), /inAccountArea \? "alo-swipe-screens" : pathname/);
});

function transitionSetup({ reduced = false, types = true, visibility = "visible" } = {}) {
  const started: string[][] = [];
  const rejected = () => Promise.reject(new Error("skipped"));
  globals.document = {
    visibilityState: visibility,
    documentElement: { dataset: reduced ? { aloMotion: "reduced" } : {} },
    startViewTransition: (options: { update: () => Promise<void>; types: string[] }) => {
      started.push(options.types);
      return { updateCallbackDone: options.update(), ready: rejected(), finished: rejected() };
    },
  };
  globals.CSS = { supports: () => types };
  globals.window = { matchMedia: () => ({ matches: false }) };
  const router = {
    state: { resolvedLocation: { pathname: "/ai" } as { pathname: string } | undefined },
    latestLocation: { pathname: "/chat" },
    startViewTransition: async (update: () => Promise<void>) => update(),
  };
  installPageTransitions(router);
  return { router, started };
}

test("only a real page change is blended, and a skipped blend is not an app error", async () => {
  const { router, started } = transitionSetup();
  let updates = 0;
  const update = async () => void updates++;
  await router.startViewTransition(update);
  assert.deepEqual(started, [["alo-page"]]);
  router.latestLocation = { pathname: "/ai" };
  await router.startViewTransition(update);
  router.state.resolvedLocation = undefined;
  await router.startViewTransition(update);
  assert.equal(started.length, 1);
  assert.equal(updates, 3);
  // Rejected `ready`/`finished` promises would fail this test run as unhandled.
  await new Promise((resolve) => setTimeout(resolve, 5));
});

test("less motion, hidden tabs and older browsers get the next page at once", async () => {
  for (const setup of [{ reduced: true }, { types: false }, { visibility: "hidden" }]) {
    const { router, started } = transitionSetup(setup);
    let updated = false;
    await router.startViewTransition(async () => void (updated = true));
    assert.equal(updated, true);
    assert.equal(started.length, 0, JSON.stringify(setup));
  }
});

test("dock, library and sidebar use the app link, and dock movement is behind both switches", () => {
  const shell = read("components/alo/AloMobileShell.tsx");
  assert.equal((shell.match(/onClick=\{openApp\}/g) ?? []).length, 4);
  assert.match(shell, /openApp\(event\);\s*folderDialog\.current\?\.close\(\);/);
  assert.match(
    read("components/alo/AloPageSidebar.tsx"),
    /openApp\(event\);\s*setOpenMobile\(false\);/,
  );
  assert.match(shell, /<AloDockGlider current=\{headingToLibrary \? "library" : activePin\}/);
  const [still, moving] = read("alo-motion.css").split(
    "@media (prefers-reduced-motion: no-preference)",
  );
  assert.doesNotMatch(still, /transition:|animation:/);
  assert.match(moving, /html:not\(\[data-alo-motion="reduced"\]\) \{/);
  assert.doesNotMatch(moving, /infinite/);
});
