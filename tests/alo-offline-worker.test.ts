import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const root = readFileSync(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
type MockFetchEvent = {
  request: { method: string; mode: string; url: string; headers: Headers };
  respondWith: (response: Promise<Response>) => void;
};
function fixture(response: Response | Error = new Response("OK")) {
  const listeners = new Map<string, (event: MockFetchEvent) => void>();
  const fetchCalls: unknown[] = [];
  const self = {
    location: { origin: "https://alo.test" },
    addEventListener: (name: string, handler: (event: MockFetchEvent) => void) =>
      listeners.set(name, handler),
  };
  runInNewContext(code, {
    self,
    URL,
    Response,
    fetch: async (req: unknown) => {
      fetchCalls.push(req);
      if (response instanceof Error) throw response;
      return response;
    },
  });
  function dispatch({
    method = "GET",
    mode = "navigate",
    url = "https://alo.test/ai?private=not-visible",
    accept = "text/html",
  } = {}) {
    let result: Promise<Response> | undefined;
    listeners.get("fetch")!({
      request: { method, mode, url, headers: new Headers({ Accept: accept }) },
      respondWith: (p: Promise<Response>) => {
        result = p;
      },
    });
    return result;
  }
  return { dispatch, fetchCalls, listeners };
}
test("only same-origin HTML GET navigations are intercepted; preserve existing push", () => {
  const { dispatch, fetchCalls, listeners } = fixture();
  for (const request of [
    { method: "POST" },
    { mode: "cors" },
    { url: "https://outside.test/" },
    { accept: "application/json" },
  ])
    assert.equal(dispatch(request), undefined);
  assert.equal(fetchCalls.length, 0);
  assert.equal(listeners.has("push"), true);
  assert.equal(listeners.has("notificationclick"), true);
});
test("online response and authentication errors pass unchanged", async () => {
  for (const status of [200, 401, 403, 404, 500]) {
    const response = new Response("server", { status });
    const { dispatch } = fixture(response);
    assert.equal(await dispatch(), response);
  }
});
test("failed navigation gets private-safe offline fallback, not cached content", async () => {
  const { dispatch, fetchCalls } = fixture(new Error("network"));
  const response = await dispatch();
  assert.ok(response);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.match(response.headers.get("Content-Security-Policy") ?? "", /default-src 'none'/);
  const html = await response.text();
  assert.match(html, /Keine Verbindung/);
  assert.match(html, /Erneut versuchen/);
  assert.doesNotMatch(html, /not-visible|<script/);
  assert.equal(fetchCalls.length, 1);
});
test("worker registers after late hydration and unregisters a stale load listener", () => {
  assert.match(root, /document.readyState === "complete"\) registerWorker\(\)/);
  assert.match(root, /window.addEventListener\("load", registerWorker, \{ once: true \}\)/);
  assert.match(root, /window.removeEventListener\("load", registerWorker\)/);
});
test("offline start supports a session-only training checklist, without posting any inputs", async () => {
  const { dispatch } = fixture(new Error("network"));
  const response = await dispatch();
  assert.ok(response);
  const body = await response.text();
  assert.match(body, /Offline trainieren/);
  assert.equal(body.match(/type="checkbox" autocomplete="off"/g)?.length, 4);
  assert.doesNotMatch(body, /<form|<script|localStorage|indexedDB|private=not-visible/i);
});
