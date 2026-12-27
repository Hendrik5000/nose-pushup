// Standalone, inactive, read-only task transport for isolated loopback fixtures.
// The caller supplies verified task credentials. Chat membership alone is not a task grant.
import { pathToFileURL } from "node:url";

const id = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const codePattern = /^[A-Za-z0-9_-]{43}$/;
const route = "/api/leitstelle/tasks";

function validId(value) {
  return typeof value === "string" && id.test(value);
}
function reject(status) {
  return Response.json(
    { error: "Auftragsübersicht nicht verfügbar." },
    {
      status,
      headers: { "cache-control": "private, no-store" },
    },
  );
}

export async function handleTaskDiscovery(request, { authenticateTaskCode, queue }) {
  // Trusted fixture server supplies authenticator and queue; no identity from user input.
  if (request.method !== "GET") return reject(405);
  const url = new URL(request.url);
  if (
    url.protocol !== "http:" ||
    url.pathname !== route ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    return reject(404);
  if (request.headers.has("origin") || request.headers.has("cookie")) return reject(403);
  const params = url.searchParams;
  if ([...params.keys()].some((key) => key !== "after") || params.getAll("after").length > 1)
    return reject(400);
  const after = params.get("after");
  if (after !== null && !validId(after)) return reject(400);
  const code = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!code) return reject(401);
  try {
    const identity = await authenticateTaskCode(code);
    if (!identity || !validId(identity.owner) || !validId(identity.agent)) return reject(403);
    const page = queue.discover(identity.owner, identity.agent, after);
    if (page.state !== "ok") return reject(403);
    return Response.json(
      { tasks: page.tasks, cursor: page.cursor, hasMore: page.hasMore },
      {
        headers: { "cache-control": "private, no-store" },
      },
    );
  } catch {
    return reject(503);
  }
}

function isolatedTaskEndpoint(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw Error("Isolierter Aufgaben-Endpunkt fehlt.");
  }
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.username ||
    url.password ||
    url.pathname !== route ||
    url.search ||
    url.hash ||
    raw !== url.href
  )
    throw Error("Nur expliziter lokaler Aufgaben-Testendpunkt erlaubt.");
  return url;
}

function safePage(value, after) {
  if (
    !value ||
    !Array.isArray(value.tasks) ||
    value.tasks.length > 50 ||
    typeof value.hasMore !== "boolean"
  )
    throw Error("Auftragsantwort ungültig.");
  let last = after;
  const tasks = [];
  for (const item of value.tasks) {
    if (
      !validId(item?.task) ||
      (last !== null && item.task <= last) ||
      !["offered", "claimed", "done"].includes(item.status)
    )
      throw Error("Auftragsantwort ungültig.");
    last = item.task;
    tasks.push({ task: item.task, status: item.status });
  }
  if (value.cursor !== last || (value.hasMore && tasks.length !== 50))
    throw Error("Auftragsantwort ungültig.");
  return { tasks, cursor: last, hasMore: value.hasMore };
}

export async function readTaskPage(code, after = null, endpoint, fetcher = fetch) {
  if (typeof code !== "string" || !codePattern.test(code)) throw Error("Aufgabencode fehlt.");
  if (after !== null && !validId(after)) throw Error("Cursor ungültig.");
  const url = isolatedTaskEndpoint(endpoint);
  if (after !== null) url.searchParams.set("after", after);
  const response = await fetcher(url, {
    method: "GET",
    headers: { authorization: "Bearer " + code },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error("Auftragsübersicht nicht verfügbar.");
  }
  // 50 short ID/status rows fit comfortably below 16 KiB, even with JSON punctuation.
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) throw Error();
      text += decoder.decode(value, { stream: true });
    }
    return safePage(JSON.parse(text + decoder.decode()), after);
  } catch {
    await reader.cancel().catch(() => {});
    throw Error("Auftragsantwort ungültig.");
  } finally {
    reader.releaseLock();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, after, ...extra] = process.argv.slice(2);
    if (command !== "read" || extra.length) throw Error();
    const result = await readTaskPage(
      process.env.ALO_LEITSTELLE_TASK_TEST_CODE,
      after ?? null,
      process.env.ALO_LEITSTELLE_TASK_TEST_URL,
    );
    console.log(JSON.stringify(result));
  } catch {
    // No endpoint, credentials, contents or unexpected response echoed.
    console.error("Auftragsübersicht konnte nicht sicher gelesen werden.");
    process.exitCode = 1;
  }
}
