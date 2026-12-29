import { fetchAiProvider } from "@/lib/ai-provider-fetch";
import { safeGeminiError, safeOpenRouterErrorMessage } from "@/lib/ai-provider-errors";
import {
  parseCompletion,
  type ChatMessage,
  type Completion,
  type ToolDefinition,
} from "@/lib/alo-code/omniroute";
import { MIRA_WORK_MODELS, type MiraWorkModel } from "@/lib/mira-model-request";
import { MIRA_AUTHORING_DEADLINE_MS, withMiraResponseDeadline } from "@/lib/mira-response-deadline";

const ADDRESS = {
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  google: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
} as const;
/** Gemini counts its thinking as output too. */
const MAX_OUTPUT = { openrouter: 8_000, google: 16_000 } as const;
const MAX_WAIT_SECONDS = 60;

/** The provider is busy. Asking again later makes sense, so this is not an error. */
export class ProviderBusy extends Error {
  constructor(
    message: string,
    readonly seconds: number,
  ) {
    super(message);
  }
}

/** Google refuses a function call without its signature, for example one another model made. */
const UNSIGNED = { google: { thought_signature: "skip_thought_signature_validator" } };

function forProvider(provider: "google" | "openrouter", messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => {
    if (message.role !== "assistant" || !message.tool_calls) return message;
    return {
      ...message,
      tool_calls: message.tool_calls.map(({ extra_content, ...call }, index) => {
        if (provider !== "google") return call;
        const signed = extra_content ?? (index === 0 ? UNSIGNED : undefined);
        return signed === undefined ? call : { ...call, extra_content: signed };
      }),
    };
  });
}

/** Google knows only a part of JSON Schema. The tools check their arguments themselves anyway. */
function forGoogle(tools: ToolDefinition[]): ToolDefinition[] {
  return tools.map(({ type, function: { parameters, ...rest } }) => {
    const { additionalProperties: _unknownToGoogle, ...known } = parameters;
    return { type, function: { ...rest, parameters: known } };
  });
}

function retrySeconds(response: Response): number {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 20;
}

export function requestMiraModel(
  {
    model,
    apiKey,
    messages,
    tools,
  }: { model: MiraWorkModel; apiKey: string; messages: ChatMessage[]; tools: ToolDefinition[] },
  fetcher: typeof fetch = fetch,
): Promise<Completion> {
  const provider = MIRA_WORK_MODELS[model];
  return withMiraResponseDeadline(
    async (signal) => {
      const response = await fetchAiProvider(
        ADDRESS[provider],
        {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            messages: forProvider(provider, messages),
            tools: provider === "google" ? forGoogle(tools) : tools,
            tool_choice: "auto",
            max_tokens: MAX_OUTPUT[provider],
            stream: false,
          }),
        },
        fetcher,
      );
      if (!response.ok) {
        const message =
          provider === "google"
            ? safeGeminiError({ status: response.status }).message
            : safeOpenRouterErrorMessage(response.status);
        const seconds = retrySeconds(response);
        // The daily limit answers with a long wait. Nobody should sit in front of that.
        if ((response.status === 429 || response.status === 503) && seconds <= MAX_WAIT_SECONDS)
          throw new ProviderBusy(message, seconds);
        throw new Error(message);
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new Error("Der KI-Anbieter hat keine lesbare Antwort geliefert.");
      }
      return parseCompletion(body);
    },
    MIRA_AUTHORING_DEADLINE_MS,
    "Das Modell hat nicht rechtzeitig geantwortet. Bitte versuche es erneut.",
  );
}
