import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { safeNext } from "../src/lib/safe-next.ts";

const source = readFileSync("public/sw.js", "utf8");
const origin = "https://alo.example";
function fixture() {
  const handlers = new Map<string, (event: Record<string, unknown>) => void>();
  const shown: [string, { data: { url: string }; body: string; actions: unknown[] }][] = [];
  const opens: string[] = [];
  let focused = 0;
  let windows: { url: string; focus: () => void }[] = [];
  vm.runInNewContext(source, {
    URL,
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (event: Record<string, unknown>) => void) =>
        handlers.set(name, handler),
      registration: {
        showNotification: async (title: string, opts: unknown) =>
          shown.push(JSON.parse(JSON.stringify([title, opts]))),
      },
    },
    clients: { matchAll: async () => windows, openWindow: async (url: string) => opens.push(url) },
  });
  async function fire(name: string, value: Record<string, unknown>) {
    const promises: Promise<unknown>[] = [];
    handlers.get(name)!({ ...value, waitUntil: (p: Promise<unknown>) => promises.push(p) });
    await Promise.all(promises);
  }
  return {
    shown,
    opens,
    fire,
    focused: () => focused,
    windowAt: (url: string) => {
      windows = [
        {
          url,
          focus: () => {
            focused++;
          },
        },
      ];
    },
  };
}
test("generic push redirects stay on Alo and match existing safe-next normalization", async () => {
  const f = fixture();
  const cases = [
    "/ai#alo-aufgaben",
    "/chat?dm=fixture",
    "/battle/fixture",
    "/coach",
    "//evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "/x/..//evil.example",
    "/%2e%2e//evil.example",
    "/\\evil.example",
    "/postfach\nevil.example",
    null,
    {},
  ];
  for (const url of cases) {
    await f.fire("push", {
      data: {
        json: () => ({
          title: "Alo",
          body: "Test",
          url,
          actions: [{ action: "accept", title: "Falsch" }],
        }),
      },
    });
    const [, options] = f.shown.at(-1)!;
    assert.equal(options.data.url, safeNext(url));
    assert.deepEqual(options.actions, []);
    await f.fire("notificationclick", { notification: { data: { url }, close: () => {} } });
    assert.equal(f.opens.at(-1), safeNext(url));
  }
});
test("an existing normalized app window is focused instead of opening a duplicate", async () => {
  const f = fixture();
  f.windowAt(origin + "/ai#alo-aufgaben");
  await f.fire("notificationclick", {
    notification: { data: { url: "/ai#alo-aufgaben" }, close: () => {} },
  });
  assert.equal(f.focused(), 1);
  assert.deepEqual(f.opens, []);
});
test("malformed notification text is replaced and truncated; personal content stays in app", async () => {
  const f = fixture();
  await f.fire("push", {
    data: { json: () => ({ title: { malformed: true }, body: "X".repeat(900) }) },
  });
  assert.equal(f.shown[0][0], "Alo");
  assert.equal(f.shown[0][1].body.length, 180);
  const coach = readFileSync("src/lib/coach.functions.ts", "utf8");
  assert.match(coach, /body: "Öffne Alo, um deine Empfehlung zu lesen\."/);
  assert.doesNotMatch(coach, /body: advice/);
  const training = readFileSync("src/hooks/useNotifications.ts", "utf8");
  assert.match(training, /"Deine tägliche Erinnerung ist fällig."/);
  assert.doesNotMatch(training, /Streak retten|Noch \$\{missing\}/);
  const inbox = readFileSync("src/components/postfach/PostfachProvider.tsx", "utf8");
  assert.match(inbox, /showNotification\(\s*"Alo-Postfach",\s*"Du hast eine neue Meldung\."/);
  assert.match(
    inbox,
    /if \(!\(await matchesSession\(\)\)\) \{\s*if \(valid\(\)\) setSyncStatus\(\(previous\) => \(\{ \.\.\.previous, failed: true \}\)\);\s*return;\s*\}\s*const next = await postfachClient.list\(\);\s*if \(!\(await matchesSession\(\)\)\) \{\s*if \(valid\(\)\) setSyncStatus\(\(previous\) => \(\{ \.\.\.previous, failed: true \}\)\);\s*return;\s*\}/,
  );
});
