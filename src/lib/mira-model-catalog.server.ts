import type {
  MiraCatalogModel,
  MiraCatalogProvider,
  MiraCatalogResult,
} from "./mira-model-catalog";
import { normalizeProviderApiKey } from "./ai-provider-errors";
import { fetchAiProvider } from "./ai-provider-fetch";
import { withMiraResponseDeadline } from "./mira-response-deadline";

const MAX_PAGES = 4;
const MAX_MODELS = 400;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const ID = /^[A-Za-z0-9._:/-]{1,160}$/;
const pageSize = 100;
type Dict = Record<string, unknown>;
const object = (value: unknown): Dict =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Dict) : {};
const safe = (value: unknown, key: string, limit = 160): string =>
  typeof value === "string" &&
  value.length <= limit &&
  !Array.from(value).some(
    (character) => character.charCodeAt(0) <= 31 || character.charCodeAt(0) === 127,
  ) &&
  !value.includes(key)
    ? value
    : "";

function endpoint(provider: MiraCatalogProvider, key: string, cursor: string, page: number) {
  switch (provider) {
    case "google": {
      const url = new URL("https://generativelanguage.googleapis.com/v1beta/models");
      url.searchParams.set("pageSize", String(pageSize));
      if (cursor) url.searchParams.set("pageToken", cursor);
      return { url, headers: { "x-goog-api-key": key } as HeadersInit };
    }
    case "anthropic": {
      const url = new URL("https://api.anthropic.com/v1/models");
      url.searchParams.set("limit", String(pageSize));
      if (cursor) url.searchParams.set("after_id", cursor);
      return {
        url,
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
        } as HeadersInit,
      };
    }
    case "openai": {
      const url = new URL("https://api.openai.com/v1/models");
      // The unpaginated endpoint also works; only follow explicitly indicated continuation.
      if (cursor) url.searchParams.set("after", cursor);
      return {
        url,
        headers: { Authorization: "Bearer " + key } as HeadersInit,
      };
    }
    case "openrouter": {
      const url = new URL("https://openrouter.ai/api/v1/models");
      url.searchParams.set("limit", String(pageSize));
      if (page) url.searchParams.set("offset", String(page * pageSize));
      return {
        url,
        headers: { Authorization: "Bearer " + key } as HeadersInit,
      };
    }
  }
}

async function boundedJson(response: Response, signal: AbortSignal): Promise<Dict> {
  const size = Number(response.headers.get("content-length"));
  if (size > MAX_BODY_BYTES) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("oversize");
  }
  if (!response.body) throw new Error("missing body");
  const reader = response.body.getReader();
  let bytes = 0;
  let json = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      if (signal.aborted) throw new Error("aborted");
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new Error("oversize");
      json += decoder.decode(next.value, { stream: true });
    }
    return object(JSON.parse(json + decoder.decode()));
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

function normalizeModel(
  provider: MiraCatalogProvider,
  entry: unknown,
  key: string,
): MiraCatalogModel | null {
  const row = object(entry);
  const rawId = safe(provider === "google" ? row.name : row.id, key);
  const id = provider === "google" && rawId.startsWith("models/") ? rawId.slice(7) : rawId;
  if (!ID.test(id)) return null;
  const name =
    safe(provider === "openrouter" ? row.name : (row.display_name ?? row.displayName), key) || id;
  const architecture = object(row.architecture);
  const values =
    provider === "google"
      ? row.supportedGenerationMethods
      : provider === "openrouter"
        ? architecture.input_modalities
        : undefined;
  const capabilities = Array.isArray(values)
    ? [
        ...new Set(
          values
            .slice(0, 40)
            .map((value) => safe(value, key, 64))
            .filter((value) => ID.test(value)),
        ),
      ].slice(0, 12)
    : [];
  const pricing = object(row.pricing);
  const validPrice = (value: unknown) =>
    (typeof value === "string" && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0);
  let price: MiraCatalogModel["price"] = "unknown";
  if (provider === "openrouter" && validPrice(pricing.prompt) && validPrice(pricing.completion)) {
    if (Number(pricing.prompt) > 0 || Number(pricing.completion) > 0) price = "priced";
    else if (id.endsWith(":free") || id === "openrouter/free") price = "free-reported";
  }
  return { id, name, capabilities, price };
}

/** Explicit credentialed metadata only; never generates or reserves any inference quota. */
export async function inspectMiraModelCatalog(
  provider: MiraCatalogProvider,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<MiraCatalogResult> {
  try {
    const key = normalizeProviderApiKey(apiKey);
    if (!key) return { status: "unauthorized" };
    return await withMiraResponseDeadline(
      async (signal): Promise<MiraCatalogResult> => {
        const models = new Map<string, MiraCatalogModel>();
        let cursor = "";
        const cursors = new Set<string>();
        for (let page = 0; page < MAX_PAGES; page++) {
          if (signal.aborted) return { status: "unavailable" };
          const target = endpoint(provider, key, cursor, page);
          const response = await fetchAiProvider(
            target.url.toString(),
            { method: "GET", headers: target.headers, signal },
            fetcher,
          );
          if (!response.ok) {
            void response.body?.cancel().catch(() => undefined);
            return {
              status:
                response.status === 401 || response.status === 403
                  ? "unauthorized"
                  : response.status === 429
                    ? "rate-limited"
                    : "unavailable",
            };
          }
          const data = await boundedJson(response, signal);
          const rows = provider === "google" ? data.models : data.data;
          if (!Array.isArray(rows)) return { status: "unavailable" };
          for (const row of rows.slice(0, MAX_MODELS)) {
            const model = normalizeModel(provider, row, key);
            if (model) models.set(model.id, model);
            if (models.size >= MAX_MODELS) break;
          }
          const next =
            provider === "google"
              ? safe(data.nextPageToken, key, 2048)
              : provider === "openrouter"
                ? object(data.links).next
                  ? String(page + 1)
                  : ""
                : data.has_more === true
                  ? safe(data.last_id ?? object(rows.at(-1)).id, key)
                  : "";
          const continuation =
            provider === "google"
              ? Boolean(data.nextPageToken)
              : provider === "openrouter"
                ? Boolean(object(data.links).next)
                : data.has_more === true;
          if (!continuation)
            return {
              status: "ok",
              models: [...models.values()],
              truncated: rows.length > MAX_MODELS || models.size >= MAX_MODELS,
            };
          if (!next || cursors.has(next) || page === MAX_PAGES - 1 || models.size >= MAX_MODELS)
            return {
              status: "ok",
              models: [...models.values()],
              truncated: true,
            };
          cursor = next;
          cursors.add(next);
        }
        return { status: "ok", models: [...models.values()], truncated: true };
      },
      10_000,
      "Modellabfrage abgelaufen.",
    );
  } catch {
    return { status: "unavailable" };
  }
}
