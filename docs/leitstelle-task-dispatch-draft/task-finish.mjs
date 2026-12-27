// Isolated local fixture only. No deployed endpoint, automatic retry or automatic execution.
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
const route = "/api/leitstelle/tasks/finish";
const id = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const codePattern = /^[A-Za-z0-9_-]{43}$/;
const valid = (value) => typeof value === "string" && id.test(value);
const safeResult = (value) =>
  typeof value === "string" &&
  value.length <= 400 &&
  value.trim() === value &&
  value.length > 0 &&
  !/[\p{Cc}\p{Cf}]|:\/\/|@|\b(?:bearer|password|passwort|api[_ -]?key|secret|token)\b|[A-Za-z0-9_-]{28,}/iu.test(
    value,
  );
const endpoint = (raw) => {
  const url = new URL(raw);
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.username ||
    url.password ||
    url.pathname !== route ||
    url.search ||
    url.hash ||
    url.href !== raw
  )
    throw Error("Isolierter Aufgaben-Testendpunkt fehlt.");
  return url;
};
const reply = (value, status = 200) =>
  Response.json(value, { status, headers: { "cache-control": "private, no-store" } });
const reject = (status) => reply({ error: "Ergebnisübermittlung nicht bestätigt." }, status);

async function boundedJson(body, limit) {
  if (!body) throw Error();
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw Error();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    await reader.cancel().catch(() => {});
    throw Error("Ungültige Auftragsnachricht.");
  } finally {
    reader.releaseLock();
  }
}

export async function handleTaskFinish(request, { authenticateTaskCode, queue }) {
  if (request.method !== "POST") return reject(405);
  try {
    endpoint(request.url);
  } catch {
    return reject(404);
  }
  if (request.headers.has("origin") || request.headers.has("cookie")) return reject(403);
  if (request.headers.get("content-type") !== "application/json") return reject(415);
  const code = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!code) return reject(401);
  let input;
  try {
    input = await boundedJson(request.body, 4096);
    if (
      !input ||
      Object.keys(input).length !== 3 ||
      !Object.hasOwn(input, "task") ||
      !Object.hasOwn(input, "claimId") ||
      !Object.hasOwn(input, "result") ||
      !valid(input.task) ||
      !valid(input.claimId) ||
      !safeResult(input.result)
    )
      return reject(400);
  } catch {
    return reject(400);
  }
  try {
    const identity = await authenticateTaskCode(code);
    if (!identity || !valid(identity.owner) || !valid(identity.agent)) return reject(403);
    const state = queue.finish(
      identity.owner,
      input.task,
      identity.agent,
      input.claimId,
      input.result,
    );
    if (state === "done" || state === "duplicate")
      return reply({ task: input.task, claimId: input.claimId, state });
    if (state === "unavailable" || state === "denied") return reject(403);
    return reject(503);
  } catch {
    return reject(503);
  }
}

export async function finishTask(code, task, claimId, result, raw, fetcher = fetch) {
  if (
    typeof code !== "string" ||
    !codePattern.test(code) ||
    !valid(task) ||
    !valid(claimId) ||
    !safeResult(result)
  )
    throw Error("Auftrag oder Ergebnis ungültig.");
  const url = endpoint(raw);
  const response = await fetcher(url, {
    method: "POST",
    headers: { authorization: "Bearer " + code, "content-type": "application/json" },
    body: JSON.stringify({ task, claimId, result }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error("Ergebnisübermittlung nicht bestätigt.");
  }
  const value = await boundedJson(response.body, 1024);
  if (
    !value ||
    value.task !== task ||
    value.claimId !== claimId ||
    Object.keys(value).length !== 3 ||
    (value.state !== "done" && value.state !== "duplicate")
  )
    throw Error("Ergebnisübermittlung nicht bestätigt.");
  return { task, state: value.state };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, task, claimId, ...extra] = process.argv.slice(2);
    if (command !== "finish" || extra.length) throw Error();
    const result = await boundedJson(Readable.toWeb(process.stdin), 4096);
    if (typeof result !== "string") throw Error();
    const ack = await finishTask(
      process.env.ALO_LEITSTELLE_TASK_TEST_CODE,
      task,
      claimId,
      result,
      process.env.ALO_LEITSTELLE_TASK_FINISH_TEST_URL,
    );
    console.log(JSON.stringify(ack));
  } catch {
    console.error(
      "Ergebnisübermittlung nicht bestätigt. Status separat prüfen; keine automatische Wiederholung.",
    );
    process.exitCode = 1;
  }
}
