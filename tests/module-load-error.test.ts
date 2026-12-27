import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { installDynamicImportRecovery } from "../src/lib/dynamic-import-recovery";
import {
  isDynamicImportFetchError,
  shouldAutoRetryDynamicImport,
} from "../src/lib/module-load-error";

const moduleMessages = [
  "Failed to fetch dynamically imported module: https://alo-web.lovable.app/assets/postfach-old.js",
  "error loading dynamically imported module: https://alo-web.lovable.app/assets/exercises-old.js",
  "Importing a module script failed.",
  "Unable to preload CSS for https://alo-web.lovable.app/assets/mira-abc123.css",
  "Unable to preload CSS for /assets/mira-abc123.css",
];

test("recognizes browser dynamic module-fetch failures without assuming their cause", () => {
  for (const message of moduleMessages) {
    assert.equal(isDynamicImportFetchError(new TypeError(message)), true);
    assert.equal(isDynamicImportFetchError({ message }), true);
  }
  assert.equal(isDynamicImportFetchError(`  ${moduleMessages[0]}  `), true);
});

test("does not turn ordinary auth, network or application errors into reloads", () => {
  for (const error of [
    new TypeError("Failed to fetch"),
    new Error("Invalid login credentials"),
    new TypeError("Cannot read properties of undefined"),
    new Error("Unexpected token in module"),
    new Error("Unable to preload CSS for invalid layout"),
    new Error("Unable to preload CSS for /assets/module.js"),
    new Error("The provided applicationServerKey is not valid."),
    new Error("Failed to fetch dynamically imported module settings from database"),
    null,
    undefined,
    {},
    { message: 404 },
  ]) {
    assert.equal(isDynamicImportFetchError(error), false);
  }
});

test("the root boundary refreshes the document only after the module-recovery button is clicked", () => {
  const root = readFileSync(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
  const boundaryStart = root.indexOf("function ErrorComponent(");
  const boundary = root.slice(boundaryStart, root.indexOf("\n}\n", boundaryStart));
  assert.match(boundary, /const moduleLoadError = isDynamicImportFetchError\(error\);/);
  assert.match(
    boundary,
    /onClick=\{\(\) => \{\s*if \(moduleLoadError\) \{\s*window\.location\.reload\(\);\s*return;\s*\}\s*if \(retrying\) return;\s*setRetrying\(true\);\s*setRetryFailed\(false\);\s*void runReportedTask\(\s*async \(\) => \{\s*await router\.invalidate\(\);\s*reset\(\);/,
  );
  assert.match(
    boundary,
    /\{moduleLoadError\s*\?\s*"App aktualisieren"\s*:\s*retrying\s*\?\s*"Wird erneut geladen …"\s*:\s*"Erneut versuchen"\}/,
  );
  assert.equal((boundary.match(/window\.location\.reload\(\)/g) ?? []).length, 1);
  assert.match(
    root,
    /accountRefreshFailed && \([\s\S]*?onClick=\{\(\) => window\.location\.reload\(\)\}/,
  );
  assert.equal((root.match(/window\.location\.reload\(\)/g) ?? []).length, 2);
});

test("retries a dynamic-import fetch failure only once while online", () => {
  const error = new TypeError(moduleMessages[0]);
  assert.equal(shouldAutoRetryDynamicImport(error, true, false), true);
  assert.equal(shouldAutoRetryDynamicImport(error, false, false), false);
  assert.equal(shouldAutoRetryDynamicImport(error, true, true), false);
  assert.equal(shouldAutoRetryDynamicImport(new TypeError("Failed to fetch"), true, false), false);
});

test("installs Vite chunk recovery before the router is created", () => {
  const router = readFileSync(new URL("../src/router.tsx", import.meta.url), "utf8");
  const recovery = readFileSync(
    new URL("../src/lib/dynamic-import-recovery.ts", import.meta.url),
    "utf8",
  );
  assert.match(router, /installDynamicImportRecovery\(\);/);
  assert.match(recovery, /vite:preloadError/);
  assert.doesNotMatch(recovery, /event\.preventDefault\(\);/);
  assert.match(recovery, /window\.location\.reload\(\);/);
  assert.match(recovery, /window\.navigator\.onLine/);
  assert.match(recovery, /RETRY_KEY/);
});

test("the nested route boundary offers document reload for asset failures only", () => {
  const boundary = readFileSync(
    new URL("../src/components/AloErrorBoundary.tsx", import.meta.url),
    "utf8",
  );
  assert.match(boundary, /assetLoadFailed: isDynamicImportFetchError\(error\)/);
  assert.match(
    boundary,
    /if \(this\.state\.assetLoadFailed\) \{\s*window\.location\.reload\(\);\s*return;/,
  );
  assert.match(boundary, /"App neu laden" : "Erneut versuchen"/);
});

test("a real preload event from a route stylesheet requests one reload and preserves the error", (t) => {
  const values = new Map<string, string>();
  let reloads = 0;
  const target = Object.assign(new EventTarget(), {
    navigator: { onLine: false },
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
    location: {
      reload: () => {
        reloads += 1;
      },
    },
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: target, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  installDynamicImportRecovery();
  const fail = () =>
    Object.assign(new Event("vite:preloadError", { cancelable: true }), {
      payload: new Error("Unable to preload CSS for /assets/mira-abc123.css"),
    });
  target.dispatchEvent(fail());
  assert.equal(reloads, 0);
  target.navigator.onLine = true;
  const first = fail();
  target.dispatchEvent(first);
  target.dispatchEvent(fail());
  assert.equal(reloads, 1);
  assert.equal(first.defaultPrevented, false);
});

test("a preload failure after user interaction stays manual; repeated setup is harmless", (t) => {
  const values = new Map<string, string>();
  let reloads = 0;
  let installs = 0;
  const target = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
    location: {
      reload: () => {
        reloads += 1;
      },
    },
  });
  const add = target.addEventListener.bind(target);
  target.addEventListener = (...args) => {
    if (args[0] === "vite:preloadError") installs++;
    add(...args);
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: target, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  installDynamicImportRecovery();
  installDynamicImportRecovery();
  assert.equal(installs, 1);
  target.dispatchEvent(new Event("input"));
  const failure = Object.assign(new Event("vite:preloadError", { cancelable: true }), {
    payload: new Error(moduleMessages[0]),
  });
  target.dispatchEvent(failure);
  assert.equal(reloads, 0);
  assert.equal(failure.defaultPrevented, false);
  assert.equal(values.size, 0);
});

test("the auto-reload latch persists across document loads in the same tab", (t) => {
  const values = new Map<string, string>();
  let reloads = 0;
  const makeWindow = () =>
    Object.assign(new EventTarget(), {
      navigator: { onLine: true },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
      location: {
        reload: () => {
          reloads += 1;
        },
      },
    });
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  for (let i = 0; i < 3; i++) {
    const target = makeWindow();
    Object.defineProperty(globalThis, "window", { value: target, configurable: true });
    installDynamicImportRecovery();
    target.dispatchEvent(new Event("load"));
    target.dispatchEvent(
      Object.assign(new Event("vite:preloadError"), { payload: new Error(moduleMessages[0]) }),
    );
  }
  assert.equal(reloads, 1);
});

test("no auto-reload when the browser cannot durably store the retry latch", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  let reloads = 0;
  for (const storage of [
    {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    },
    {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    },
    { getItem: () => null, setItem: () => {} },
  ]) {
    const target = Object.assign(new EventTarget(), {
      navigator: { onLine: true },
      sessionStorage: storage,
      location: {
        reload: () => {
          reloads++;
        },
      },
    });
    Object.defineProperty(globalThis, "window", { value: target, configurable: true });
    installDynamicImportRecovery();
    const failure = Object.assign(new Event("vite:preloadError", { cancelable: true }), {
      payload: new Error(moduleMessages[0]),
    });
    target.dispatchEvent(failure);
    assert.equal(failure.defaultPrevented, false);
  }
  assert.equal(reloads, 0);
});
