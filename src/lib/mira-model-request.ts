/** One request of a working agent to a model of Mira, checked on Alo's server. */
import { normalizeProviderApiKey } from "@/lib/ai-provider-errors";
import type { ChatMessage, ToolCall } from "@/lib/alo-code/omniroute";

/** Only fixed models. None of them changes by itself into another one that costs money. */
export const MIRA_WORK_MODELS = {
  "gemini-4-hydrogen": "google",
  "gemini-3.1-flash-lite": "google",
  "openrouter/free": "openrouter",
} as const;
export type MiraWorkModel = keyof typeof MIRA_WORK_MODELS;
export type MiraWorkPurpose = "code" | "agent";

export const isMiraWorkModel = (value: unknown): value is MiraWorkModel =>
  typeof value === "string" && Object.hasOwn(MIRA_WORK_MODELS, value);

/** Room for what an agent has read so far. The loop itself shortens earlier than this. */
export const MAX_CONVERSATION_CHARS: Record<MiraWorkPurpose, number> = {
  code: 400_000,
  agent: 200_000,
};
const MAX_MESSAGES = 600;

export type MiraWorkRequest = {
  purpose: MiraWorkPurpose;
  model: MiraWorkModel;
  messages: ChatMessage[];
  key:
    | { from: "tab"; value: string }
    | { from: "account" | "shared"; expectedUserId: string | undefined };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const refuse = (): never => {
  throw new Error("Der Gesprächsverlauf des Auftrags ist ungültig.");
};
const textOf = (value: unknown): string => (typeof value === "string" ? value : refuse());

/** Known fields only, so nothing else ever reaches a provider. */
function readCall(value: unknown): ToolCall {
  if (!isRecord(value) || !isRecord(value.function)) return refuse();
  return {
    id: textOf(value.id).slice(0, 200),
    type: "function",
    function: {
      name: textOf(value.function.name).slice(0, 100),
      arguments: textOf(value.function.arguments),
    },
    ...(isRecord(value.extra_content) ? { extra_content: value.extra_content } : {}),
  };
}

function readMessage(value: unknown, index: number): ChatMessage {
  if (!isRecord(value)) return refuse();
  // The instructions come first and only once.
  if ((value.role === "system") !== (index === 0)) return refuse();
  switch (value.role) {
    case "system":
    case "user":
      return { role: value.role, content: textOf(value.content) };
    case "tool":
      return {
        role: "tool",
        tool_call_id: textOf(value.tool_call_id).slice(0, 200),
        content: textOf(value.content),
      };
    case "assistant": {
      const calls = Array.isArray(value.tool_calls) ? value.tool_calls.map(readCall) : [];
      return {
        role: "assistant",
        content: value.content === null ? null : textOf(value.content),
        ...(calls.length ? { tool_calls: calls } : {}),
      };
    }
    default:
      return refuse();
  }
}

export function readMiraWorkRequest(input: unknown): MiraWorkRequest {
  const raw = isRecord(input) ? input : {};
  const { purpose, model } = raw;
  if (purpose !== "code" && purpose !== "agent") throw new Error("Unbekannter Auftrag.");
  if (!isMiraWorkModel(model)) throw new Error("Dieses Modell ist in Alo nicht freigeschaltet.");
  const conversation = textOf(raw.conversation);
  if (conversation.length > MAX_CONVERSATION_CHARS[purpose])
    throw new Error("Der Auftrag ist zu lang geworden. Starte einen neuen.");
  let list: unknown;
  try {
    list = JSON.parse(conversation);
  } catch {
    return refuse();
  }
  if (!Array.isArray(list) || list.length < 2 || list.length > MAX_MESSAGES) return refuse();

  const provider = isRecord(raw.provider) ? raw.provider : {};
  if (provider.id !== MIRA_WORK_MODELS[model])
    throw new Error("Modell und Anbieter passen nicht zusammen.");
  const value = normalizeProviderApiKey(provider.apiKey);
  const shared = provider.useSharedKey === true;
  const saved = provider.useSavedKey === true;
  if (Number(Boolean(value)) + Number(shared) + Number(saved) !== 1)
    throw new Error(
      "Für dieses Modell fehlt ein eindeutiger Zugang. Prüfe die Mira-Einstellungen.",
    );
  if (shared && model !== "openrouter/free")
    throw new Error("Nur OpenRouter Free ist gemeinsam verfügbar.");
  return {
    purpose,
    model,
    messages: list.map(readMessage),
    key: value
      ? { from: "tab", value }
      : {
          from: shared ? "shared" : "account",
          expectedUserId:
            typeof provider.expectedUserId === "string" ? provider.expectedUserId : undefined,
        },
  };
}
