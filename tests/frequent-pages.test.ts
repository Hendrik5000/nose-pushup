import assert from "node:assert/strict";
import { test } from "node:test";
import { trackAppOpen, emptyUsageStore } from "../src/lib/alo-preferences";
import { setAloOwner } from "../src/lib/alo-store";
import { frequentPageParts, frequentPages } from "../src/lib/frequent-pages";

const usage = (opens: Record<string, number>) =>
  ({ ...emptyUsageStore(), opens }) as Parameters<typeof frequentPages>[0];

test("the three most used pages are prepared, not the open one or a single visit", () => {
  const opens = { mira: 50, workout: 9, nexus: 12, health: 7, games: 5, clubs: 2 };
  assert.deepEqual(frequentPages(usage(opens), "/ai"), ["/chat", "/training", "/health"]);
  assert.deepEqual(frequentPages(usage(opens), "/training"), ["/ai", "/chat", "/health"]);
  assert.deepEqual(frequentPages(usage({ clubs: 2 }), "/ai"), []);
  assert.deepEqual(frequentPages(trackAppOpen(emptyUsageStore(), "health"), "/ai"), []);
});

function onDevice(effectiveType: string | undefined, check: () => void | Promise<void>) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { connection: { effectiveType } },
  });
  return Promise.resolve(check()).finally(() => {
    if (before) Object.defineProperty(globalThis, "navigator", before);
    else Reflect.deleteProperty(globalThis, "navigator");
  });
}

test("only program files are fetched: no page, no access check, no data", async () => {
  const stored = new Map<string, string>();
  const scope = globalThis as Record<string, unknown>;
  const before = scope.localStorage;
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  const windowBefore = scope.window;
  scope.window = { localStorage: storage };
  try {
    setAloOwner("alex");
    const { writeLocal } = await import("../src/lib/local-store");
    writeLocal("usage", { ...emptyUsageStore(), opens: { nexus: 8 } });
    const chunks: string[] = [];
    // Anything else asked of the router fails here.
    const router = {
      getMatchedRoutes: (path: string) => [[{ id: "frame" }, { id: path }], {}],
      loadRouteChunk: async (route: { id: string }) => void chunks.push(route.id),
    };
    await onDevice("4g", async () => {
      const parts = frequentPageParts(router as never, "/ai");
      assert.equal(parts.length, 1);
      assert.deepEqual(chunks, [], "nothing before the page is quiet");
      await parts[0].preload();
      assert.deepEqual(chunks, ["frame", "/chat"]);
    });
    await onDevice("3g", () => assert.deepEqual(frequentPageParts(router as never, "/ai"), []));
    setAloOwner("kim");
    await onDevice("4g", () => assert.deepEqual(frequentPageParts(router as never, "/ai"), []));
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: before });
    scope.window = windowBefore;
  }
});
