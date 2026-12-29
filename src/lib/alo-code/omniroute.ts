/**
 * Direct connection from this browser to the user's own OmniRoute server.
 * Address and key never pass through Alo's server.
 */
export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolDefinition = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};
export type Completion = {
  message: Extract<ChatMessage, { role: "assistant" }>;
  tokens: number;
  cutOff: boolean;
};
export type OmniRouteConnection = { baseUrl: string; apiKey: string };

/** Alo never requests automatic routing or a model that is not explicitly free. */
export const FREE_CODE_MODEL = "openrouter/free";
/**
 * OmniRoute puts the provider's name in front of the model's own name, so a connected
 * OpenRouter account lists its free model with the prefix twice.
 */
const FREE_CODE_MODELS: readonly unknown[] = [`openrouter/${FREE_CODE_MODEL}`, FREE_CODE_MODEL];
export const isFreeCodeModel = (model: unknown): model is string =>
  FREE_CODE_MODELS.includes(model);
/** The name under which this server offers the free model, if it does. */
export const findFreeCodeModel = (offered: readonly string[]): string | undefined =>
  FREE_CODE_MODELS.filter(isFreeCodeModel).find((model) => offered.includes(model));

const MAX_OUTPUT_TOKENS = 8_000;
const ANSWER_TIMEOUT_MS = 5 * 60_000;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Accepts `localhost:20128`, `https://ai.example.org` or the full `/v1` address. */
export function normalizeOmniRouteUrl(input: string): string {
  const text = input.trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(text);
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `${local ? "http" : "https"}://${text}`);
  } catch {
    throw new Error("Die OmniRoute-Adresse ist ungültig.");
  }
  if (!text || url.username || url.password || url.search || url.hash)
    throw new Error("Die OmniRoute-Adresse ist ungültig.");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)))
    throw new Error(
      "OmniRoute braucht eine https-Adresse. Nur auf diesem Gerät (localhost) geht es ohne.",
    );
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${path.endsWith("/v1") ? path : `${path}/v1`}`;
}

async function request(
  { baseUrl, apiKey }: OmniRouteConnection,
  path: string,
  init: RequestInit,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<unknown> {
  signal.throwIfAborted();
  let response: Response;
  try {
    response = await fetcher(`${baseUrl}${path}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${apiKey}` },
      // A redirect could hand the key to a different server.
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(
      "OmniRoute antwortet nicht. Prüfe, ob der Server läuft, die Adresse stimmt und der Browser den Zugriff auf das lokale Netzwerk erlaubt.",
    );
  }
  signal.throwIfAborted();
  if (response.status === 401 || response.status === 403)
    throw new Error("OmniRoute hat den API-Key abgelehnt.");
  if (response.status === 402 || response.status === 429)
    throw new Error("Das Kontingent bei OmniRoute oder dem KI-Anbieter ist gerade erschöpft.");
  if (response.status === 413)
    throw new Error("Der Auftrag ist für das gewählte Modell zu groß geworden.");
  if (!response.ok)
    throw new Error(
      `OmniRoute meldet Fehler ${response.status}. Prüfe das Modell und den verbundenen Anbieter.`,
    );
  try {
    const result = (await response.json()) as unknown;
    signal.throwIfAborted();
    return result;
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error("Die Antwort von OmniRoute war unlesbar.");
  }
}

export async function listModels(
  connection: OmniRouteConnection,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<string[]> {
  const body = await request(
    connection,
    "/models",
    { method: "GET" },
    signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
    fetcher,
  );
  const rows = isRecord(body) && Array.isArray(body.data) ? body.data : null;
  if (!rows) throw new Error("Unter dieser Adresse antwortet kein OmniRoute.");
  const ids = rows.flatMap((row) =>
    isRecord(row) && typeof row.id === "string" && row.id ? [row.id.slice(0, 200)] : [],
  );
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

export function parseCompletion(body: unknown): Completion {
  const choice = isRecord(body) && Array.isArray(body.choices) ? body.choices[0] : null;
  const raw = isRecord(choice) && isRecord(choice.message) ? choice.message : null;
  if (!isRecord(body) || !isRecord(choice) || !raw)
    throw new Error("Das Modell hat keine verwertbare Antwort geliefert.");
  const calls = (Array.isArray(raw.tool_calls) ? raw.tool_calls : []).flatMap(
    (call, index): ToolCall[] => {
      const fn = isRecord(call) && isRecord(call.function) ? call.function : null;
      if (!isRecord(call) || !fn || typeof fn.name !== "string") return [];
      return [
        {
          id: typeof call.id === "string" && call.id ? call.id : `call_${index}`,
          type: "function",
          function: {
            name: fn.name,
            arguments:
              typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments ?? {}),
          },
        },
      ];
    },
  );
  const usage = isRecord(body.usage) ? body.usage : {};
  return {
    message: {
      role: "assistant",
      content: typeof raw.content === "string" ? raw.content : null,
      ...(calls.length ? { tool_calls: calls } : {}),
    },
    tokens: typeof usage.total_tokens === "number" ? usage.total_tokens : 0,
    cutOff: choice.finish_reason === "length",
  };
}

export async function complete(
  connection: OmniRouteConnection,
  model: string,
  messages: ChatMessage[],
  tools: ToolDefinition[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Completion> {
  if (!isFreeCodeModel(model))
    throw new Error("Alo Code erlaubt nur openrouter/free, ohne automatischen Modellwechsel.");
  const timeout = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
  try {
    return parseCompletion(
      await request(
        connection,
        "/chat/completions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages,
            tools,
            tool_choice: "auto",
            max_tokens: MAX_OUTPUT_TOKENS,
            stream: false,
          }),
        },
        AbortSignal.any([signal, timeout]),
        fetcher,
      ),
    );
  } catch (error) {
    if (timeout.aborted && !signal.aborted)
      throw new Error("Das Modell hat zu lange nicht geantwortet.");
    throw error;
  }
}
