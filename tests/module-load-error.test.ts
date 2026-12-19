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
  assert.match(root, /const moduleLoadError = isDynamicImportFetchError\(error\);/);
  assert.match(
    root,
    /onClick=\{\(\) => \{\s*if \(moduleLoadError\) \{\s*window\.location\.reload\(\);\s*return;\s*\}\s*router\.invalidate\(\);\s*reset\(\);/,
  );
  assert.match(root, /\{moduleLoadError \? "App aktualisieren" : "Erneut versuchen"\}/);
  assert.equal((root.match(/window\.location\.reload\(\)/g) ?? []).length, 1);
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
