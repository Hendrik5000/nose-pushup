/**
 * Direct connection from this browser to the user's own OmniRoute server.
 * Address and key never pass through Alo's server.
 */
export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  /** Gemini signs its thinking per call and refuses the next request without it. */
  extra_content?: unknown;
};
/** What a model thought before its tool calls. Strong models need it back, unchanged. */
type Reasoning = {
  reasoning_details?: unknown[];
  reasoning_content?: string;
  reasoning?: string;
};
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | ({ role: "assistant"; content: string | null; tool_calls?: ToolCall[] } & Reasoning)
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
export type OmniRouteConnection = {
  baseUrl: string;
  apiKey: string;
  /** Models that only accept the short form, so they are not asked twice each time. */
  plain?: Set<string>;
};

/** The model Alo Code uses as long as nobody chooses another one for a task. */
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

/** Automatic routing may end at any model at any price, so nobody could agree to it. */
export const isAutomaticModel = (model: string) => /(^|[/:])auto([/:_-]|$)/i.test(model.trim());
/** Anything but the free route may cost money and needs the person's consent for each task. */
export const mayUseModel = (model: string, paid: boolean) =>
  (paid && Boolean(model.trim()) && !isAutomaticModel(model)) || isFreeCodeModel(model);

/** Thinking counts as output too, so a small limit cuts strong models off in mid-file. */
const MAX_OUTPUT_TOKENS = 32_000;
const SMALL_OUTPUT_TOKENS = 8_000;
const ANSWER_TIMEOUT_MS = 10 * 60_000;
/** Busy or restarting servers get another try. Nothing was answered yet, so nothing is lost. */
const BUSY = new Set([502, 503, 504, 529]);
const MAX_TRIES = 4;
const MAX_WAIT_MS = 60_000;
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

export class OmniRouteError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
  }
}

function retryAfter(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(wait) ? Math.max(0, wait) : null;
}

export const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });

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
  if (!response.ok) {
    const { status } = response;
    const message =
      status === 401 || status === 403
        ? "OmniRoute hat den API-Key abgelehnt."
        : status === 402 || status === 429
          ? "Das Kontingent bei OmniRoute oder dem KI-Anbieter ist gerade erschöpft."
          : status === 413
            ? "Der Auftrag ist für das gewählte Modell zu groß geworden."
            : `OmniRoute meldet Fehler ${status}. Prüfe das Modell und den verbundenen Anbieter.`;
    throw new OmniRouteError(message, status, retryAfter(response));
  }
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
          ...(call.extra_content === undefined ? {} : { extra_content: call.extra_content }),
        },
      ];
    },
  );
  const details = Array.isArray(raw.reasoning_details) && raw.reasoning_details.length > 0;
  const text = (key: "reasoning_content" | "reasoning") =>
    typeof raw[key] === "string" && raw[key] ? { [key]: raw[key] } : {};
  const reasoning: Reasoning = {
    ...(details ? { reasoning_details: raw.reasoning_details as unknown[] } : {}),
    ...text("reasoning_content"),
    // The plain copy only where there is nothing better, or the same thoughts count twice.
    ...(details || raw.reasoning_content ? {} : text("reasoning")),
  };
  const usage = isRecord(body.usage) ? body.usage : {};
  return {
    message: {
      role: "assistant",
      content: typeof raw.content === "string" ? raw.content : null,
      ...(calls.length ? { tool_calls: calls } : {}),
      ...reasoning,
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
  {
    thorough = false,
    paid = false,
    onWait = () => {},
    fetcher = fetch,
    wait = pause,
  }: {
    /** Asks for more thinking. Models without that setting are asked again without it. */
    thorough?: boolean;
    /** The person agreed to this model and its possible costs for this task. */
    paid?: boolean;
    onWait?: (seconds: number) => void;
    fetcher?: typeof fetch;
    wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  } = {},
): Promise<Completion> {
  if (!mayUseModel(model, paid))
    throw new Error(
      isAutomaticModel(model)
        ? "Alo Code nutzt keinen automatischen Modellwechsel. Wähle ein bestimmtes Modell."
        : "Ohne deine Zustimmung nutzt Alo Code nur openrouter/free.",
    );
  let plain = connection.plain?.has(model) ?? false;
  for (let attempt = 1; ; attempt++) {
    const timeout = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
    try {
      const answer = parseCompletion(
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
              max_tokens: plain ? SMALL_OUTPUT_TOKENS : MAX_OUTPUT_TOKENS,
              ...(thorough && !plain ? { reasoning_effort: "high" } : {}),
              stream: false,
            }),
          },
          AbortSignal.any([signal, timeout]),
          fetcher,
        ),
      );
      if (plain) (connection.plain ??= new Set()).add(model);
      return answer;
    } catch (error) {
      if (timeout.aborted && !signal.aborted)
        throw new Error("Das Modell hat zu lange nicht geantwortet.");
      if (!(error instanceof OmniRouteError) || signal.aborted) throw error;
      // A paid attempt may already have incurred costs. Never issue another paid request here.
      // A quota response is terminal even for a free model.
      if (paid || error.status === 429) throw error;
      // Smaller models refuse the long answer or the extra thinking: once more without both.
      if ((error.status === 400 || error.status === 422) && !plain && attempt < MAX_TRIES) {
        plain = true;
        continue;
      }
      const delay = error.retryAfterMs ?? 2_000 * 2 ** (attempt - 1);
      if (!BUSY.has(error.status) || attempt >= MAX_TRIES || delay > MAX_WAIT_MS) throw error;
      onWait(Math.max(1, Math.round(delay / 1000)));
      await wait(delay, signal);
    }
  }
}
