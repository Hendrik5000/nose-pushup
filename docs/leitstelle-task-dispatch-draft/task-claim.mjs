// Isolated local fixture only. No deployed endpoint, automatic retry or automatic execution.
import { pathToFileURL } from "node:url";
const route = "/api/leitstelle/tasks/claim";
const id = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const codePattern = /^[A-Za-z0-9_-]{43}$/;
const valid = (value) => typeof value === "string" && id.test(value);
const safeInstructions = (value) =>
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
const reject = (status) => reply({ error: "Auftragsannahme nicht bestätigt." }, status);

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

export async function handleTaskClaim(request, { authenticateTaskCode, queue }) {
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
    input = await boundedJson(request.body, 1024);
    if (
      !input ||
      Object.keys(input).length !== 2 ||
      !Object.hasOwn(input, "task") ||
      !Object.hasOwn(input, "claimId") ||
      !valid(input.task) ||
      !valid(input.claimId)
    )
      return reject(400);
  } catch {
    return reject(400);
  }
  try {
    const identity = await authenticateTaskCode(code);
    if (!identity || !valid(identity.owner) || !valid(identity.agent)) return reject(403);
    const result = queue.claim(identity.owner, input.task, identity.agent, input.claimId);
    if (result.state === "claimed" && safeInstructions(result.instructions))
      return reply({
        task: input.task,
        claimId: input.claimId,
        state: "claimed",
        instructions: result.instructions,
      });
    if (result.state === "already-claimed")
      return reply({ task: input.task, claimId: input.claimId, state: "already-claimed" });
    if (result.state === "unavailable" || result.state === "denied") return reject(403);
    return reject(503);
  } catch {
    return reject(503);
  }
}

export async function claimTask(code, task, claimId, raw, fetcher = fetch) {
  if (typeof code !== "string" || !codePattern.test(code) || !valid(task) || !valid(claimId))
    throw Error("Auftrag oder Code ungültig.");
  const url = endpoint(raw);
  const response = await fetcher(url, {
    method: "POST",
    headers: { authorization: "Bearer " + code, "content-type": "application/json" },
    body: JSON.stringify({ task, claimId }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error("Auftragsannahme nicht bestätigt.");
  }
  const value = await boundedJson(response.body, 8192);
  if (!value || value.task !== task || value.claimId !== claimId)
    throw Error("Auftragsannahme nicht bestätigt.");
  if (value.state === "claimed" && safeInstructions(value.instructions))
    return { task, state: "claimed", instructions: value.instructions };
  if (value.state === "already-claimed" && !Object.hasOwn(value, "instructions"))
    return { task, state: "already-claimed" };
  throw Error("Auftragsannahme nicht bestätigt.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, task, claimId, ...extra] = process.argv.slice(2);
    if (command !== "claim" || extra.length) throw Error();
    const result = await claimTask(
      process.env.ALO_LEITSTELLE_TASK_TEST_CODE,
      task,
      claimId,
      process.env.ALO_LEITSTELLE_TASK_CLAIM_TEST_URL,
    );
    console.log(JSON.stringify(result));
  } catch {
    // A transport failure may occur after a committed claim; never retry or imply it failed.
    console.error(
      "Auftragsannahme nicht bestätigt. Status separat prüfen; nicht automatisch erneut ausführen.",
    );
    process.exitCode = 1;
  }
}
