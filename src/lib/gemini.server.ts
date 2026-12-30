import { FinishReason, GoogleGenAI, ThinkingLevel, type Content, type Part } from "@google/genai";
import type { MiraAttachment, MiraProviderMessage } from "@/lib/mira-attachments";
import { normalizeProviderApiKey, safeGeminiError } from "@/lib/ai-provider-errors";
import { isGeminiModelMode, resolveGeminiModelForTask } from "@/lib/gemini-models";
import { MIRA_ANSWER_CUT_OFF } from "@/lib/mira-failure";
import {
  MIRA_AUTHORING_DEADLINE_MS,
  MIRA_PROVIDER_DEADLINE_MS,
  MiraResponseTimeout,
  withMiraResponseDeadline,
} from "@/lib/mira-response-deadline";

export { isGeminiModelMode };

const MAX_OUTPUT_TOKENS = 1200;
/** Gemini counts its thinking as output. An app of 16 KB needs about 6,000 tokens on top of that. */
const MAX_AUTHORING_OUTPUT_TOKENS = 16_384;
const DEEP_REASONING_TASKS = new Set([
  "science",
  "coding",
  "stats_analysis",
  "training_plan",
  "form_technique",
]);

function buildBinaryParts(attachments: readonly MiraAttachment[]): Part[] {
  return attachments.flatMap((item) => {
    if (!item.dataUrl || (!item.mime.startsWith("image/") && item.mime !== "application/pdf")) {
      return [];
    }
    const commaIndex = item.dataUrl.indexOf(",");
    const data = commaIndex < 0 ? "" : item.dataUrl.slice(commaIndex + 1);
    return data ? [{ inlineData: { mimeType: item.mime, data } }] : [];
  });
}

export async function runGeminiChat({
  apiKey,
  messages,
  systemInstruction,
  task,
  requestedModel = "auto",
  authoring = false,
}: {
  apiKey: string;
  messages: readonly MiraProviderMessage[];
  systemInstruction: string;
  task: string;
  requestedModel?: string;
  /** The answer is an app draft: it has to be complete, and it has to be JSON. */
  authoring?: boolean;
}): Promise<{ reply: string; model: string }> {
  if (messages.length === 0) throw new Error("Keine Nachricht");
  if (!isGeminiModelMode(requestedModel)) throw new Error("Gemini-Modell nicht freigegeben.");
  const normalizedApiKey = normalizeProviderApiKey(apiKey);
  if (!normalizedApiKey) {
    throw new Error("Gemini-API-Key fehlt. Bitte prüfe deine Mira-Einstellungen.");
  }

  const model = resolveGeminiModelForTask(task, requestedModel);
  const lastMessage = messages[messages.length - 1];
  const history: Content[] = messages.slice(0, -1).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
  const binaryParts = buildBinaryParts(lastMessage.attachments ?? []);
  const finalMessage: string | Part[] =
    binaryParts.length > 0 ? [...binaryParts, { text: lastMessage.content }] : lastMessage.content;
  const config = {
    systemInstruction,
    automaticContinuation: false,
    maxOutputTokens: authoring ? MAX_AUTHORING_OUTPUT_TOKENS : MAX_OUTPUT_TOKENS,
    ...(authoring ? { responseMimeType: "application/json" } : {}),
    ...(model === "gemini-4-hydrogen"
      ? {
          thinkingConfig: {
            thinkingLevel: DEEP_REASONING_TASKS.has(task)
              ? ThinkingLevel.HIGH
              : ThinkingLevel.MEDIUM,
          },
        }
      : {}),
  };

  let cutOff = false;
  try {
    // Do not let hosting environment defaults select Vertex AI or another API endpoint.
    const ai = new GoogleGenAI({
      apiKey: normalizedApiKey,
      vertexai: false,
      apiVersion: "v1beta",
      httpOptions: {
        baseUrl: "https://generativelanguage.googleapis.com",
        retryOptions: { attempts: 1 },
      },
    });
    const chat = ai.chats.create({ model, history, config });
    const response = await withMiraResponseDeadline(
      (abortSignal) =>
        chat.sendMessage({ message: finalMessage, config: { ...config, abortSignal } }),
      authoring ? MIRA_AUTHORING_DEADLINE_MS : MIRA_PROVIDER_DEADLINE_MS,
      "Google Gemini hat nicht rechtzeitig geantwortet. Bitte versuche es erneut oder wähle in den Mira-Einstellungen das schnelle Modell.",
    );
    cutOff = authoring && response.candidates?.[0]?.finishReason === FinishReason.MAX_TOKENS;
    if (!cutOff) return { reply: (response.text ?? "").trim(), model };
  } catch (error) {
    if (error instanceof MiraResponseTimeout) throw error;
    throw safeGeminiError(error);
  }
  throw new Error(MIRA_ANSWER_CUT_OFF);
}
