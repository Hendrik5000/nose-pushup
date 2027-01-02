import { assertMiraAccountIdentity } from "./mira-account-identity";
import type { NativeMiraReplyStyleStatus } from "./native-mira-reply-style";

export type NativeMiraMessage = { role: "user" | "assistant"; content: string };
export type NativeMiraInput = {
  expectedUserId: string;
  messages: NativeMiraMessage[];
};
type Verified = { userId: string; claims: unknown };
type Dependencies = {
  verify: (token: string) => Promise<Verified | null>;
  checkRate: (owner: string) => void;
  run: (
    input: NativeMiraInput,
    owner: string,
    sessionId: string,
  ) => Promise<{
    reply: string;
    model: string;
    replyStyle?: NativeMiraReplyStyleStatus;
  }>;
};

const MAX_BYTES = 32768;
function json(status: number, body: object) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function parseNativeMira(value: unknown): NativeMiraInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).length !== 2 ||
    typeof raw.expectedUserId !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(raw.expectedUserId) ||
    !Array.isArray(raw.messages) ||
    raw.messages.length < 1 ||
    raw.messages.length > 16 ||
    raw.messages.length % 2 !== 1
  )
    return null;
  let length = 0;
  const messages: NativeMiraMessage[] = [];
  for (const [index, item] of raw.messages.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const message = item as Record<string, unknown>;
    const role = index % 2 === 0 ? "user" : "assistant";
    if (
      Object.keys(message).length !== 2 ||
      message.role !== role ||
      typeof message.content !== "string" ||
      !message.content.trim() ||
      message.content.length > 6000
    )
      return null;
    length += message.content.length;
    messages.push({ role, content: message.content });
  }
  if (length > 12000) return null;
  return { expectedUserId: raw.expectedUserId, messages };
}

async function boundedBody(request: Request) {
  if (!request.body) return null;
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0,
    text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return parseNativeMira(JSON.parse(text));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/** A mobile first-party endpoint: no provider URL, key, arbitrary model or system prompt from client. */
export async function nativeMiraWith(request: Request, deps: Dependencies) {
  if (request.method !== "POST") return json(405, { error: "POST erforderlich." });
  const type = request.headers.get("content-type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() !== "application/json")
    return json(415, { error: "JSON erforderlich." });
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
  if (!token || token.length > 16000) return json(401, { error: "Anmeldung erforderlich." });
  try {
    const verified = await deps.verify(token);
    if (!verified) return json(401, { error: "Anmeldung erforderlich." });
    const input = await boundedBody(request);
    if (!input) return json(400, { error: "Ungültige Nachricht." });
    let sessionId: string;
    try {
      sessionId = assertMiraAccountIdentity(input.expectedUserId, verified.userId, verified.claims);
    } catch {
      return json(403, { error: "Alo-Konto nicht bestätigt." });
    }
    try {
      deps.checkRate(verified.userId);
    } catch {
      return json(429, { error: "Bitte kurz warten." });
    }
    // The dependency uses only the authenticated account's vaulted Gemini key.
    const result = await deps.run(input, verified.userId, sessionId);
    if (result.model !== "gemini-3.1-flash-lite" || !result.reply.trim())
      throw Error("Keine Antwort.");
    return json(200, {
      reply: result.reply.slice(0, 16000),
      provider: "google",
      model: result.model,
      ...(result.replyStyle === "account" ||
      result.replyStyle === "default" ||
      result.replyStyle === "unavailable"
        ? { replyStyle: result.replyStyle }
        : {}),
    });
  } catch {
    // No provider error payload, API key, account details or internal diagnostic is returned.
    return json(503, {
      error: "Mira nicht verfügbar. Schlüssel und Kontingent prüfen.",
    });
  }
}
