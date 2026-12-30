import {
  miraReplyPreferenceInstruction,
  normalizeMiraReplyPreferences,
} from "@/lib/mira-reply-preferences";
import { fetchAiProvider, readOpenRouterReply } from "@/lib/ai-provider-fetch";
import {
  assertMiraAttachmentProvider,
  validateMiraAttachments,
  miraTextAttachmentContext,
  miraInputCharacterCount,
  type MiraAttachment,
} from "@/lib/mira-attachments";
import { buildMiraSystemPrompt, prepareMiraProviderMessages } from "@/lib/mira-response-policy";
import { buildMarketplaceMiraSystemInstructions } from "@/lib/marketplace-authoring";
import { runGeminiChat } from "@/lib/gemini.server";
import { isGeminiModelMode } from "@/lib/gemini-models";
import { MIRA_LOOKUP_MAX_CHARS, MIRA_SYSTEM_MAX_CHARS } from "@/lib/mira-context-window";
import { normalizeProviderApiKey, safeOpenRouterErrorMessage } from "@/lib/ai-provider-errors";
import {
  MIRA_AUTHORING_DEADLINE_MS,
  MIRA_PROVIDER_DEADLINE_MS,
  withMiraResponseDeadline,
} from "@/lib/mira-response-deadline";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMiraAccountIdentity } from "@/lib/mira-account-identity";

type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "lovable"
  | "custom"
  | "openrouter"
  | "cerebras"
  | "cloudflare";

type ProviderPayload = {
  id: ProviderId;
  apiKey: string;
  model: string;
  useSavedKey?: boolean;
  useSharedKey?: boolean;
  expectedUserId?: string;
};

type InMsg = {
  role: "user" | "assistant";
  content: string;
  imageDataUrl?: string;
  attachments?: MiraAttachment[];
};

type SuperAiResult = {
  reply: string;
  provider: ProviderId;
  model: string;
  task: string;
  sharedRemaining?: number;
};

const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_WINDOW = 20;
const MAX_INPUT_CHARS = 12_000;
const MAX_API_KEY_CHARS = 500;
const OPENROUTER_MODEL = "openrouter/free";

function assertOpenRouterModelAllowed(model: string) {
  if (model !== OPENROUTER_MODEL) throw new Error("Modell nicht erlaubt.");
}

function checkUserRateLimit(userId: string) {
  const now = Date.now();
  const prev = rateBuckets.get(userId) ?? [];
  const recent = prev.filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_PER_WINDOW) {
    throw new Error("Rate limit — bitte kurz warten (max. 20 Anfragen / Minute).");
  }
  recent.push(now);
  rateBuckets.set(userId, recent);
  if (rateBuckets.size > 5000) {
    for (const [key, values] of rateBuckets) {
      if (!values.some((time) => now - time < RATE_WINDOW_MS)) rateBuckets.delete(key);
    }
  }
}

async function callOpenAICompat(
  apiKey: string,
  model: string,
  system: string,
  messages: InMsg[],
  authoring = false,
): Promise<string> {
  return withMiraResponseDeadline(
    async (signal) => {
      const response = await fetchAiProvider("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: authoring ? 8192 : 1200,
          messages: [
            { role: "system", content: system },
            ...messages.map((message) => ({ role: "user", content: message.content })),
          ],
        }),
      });
      if (signal.aborted) {
        throw new Error("Die OpenRouter-Anfrage wurde abgebrochen.");
      }
      if (!response.ok) {
        throw new Error(safeOpenRouterErrorMessage(response.status));
      }
      return readOpenRouterReply(response, { complete: authoring });
    },
    authoring ? MIRA_AUTHORING_DEADLINE_MS : MIRA_PROVIDER_DEADLINE_MS,
    "OpenRouter hat nicht rechtzeitig geantwortet. Bitte versuche es erneut.",
  );
}

export const superAiChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const raw = (input ?? {}) as {
      messages?: InMsg[];
      attachments?: unknown;
      provider?: ProviderPayload;
      task?: string;
      generationMode?: unknown;
      replyPreferences?: unknown;
      systemExtra?: string;
    };
    const messages = Array.isArray(raw.messages) ? raw.messages : [];
    const cleaned = messages
      .filter(
        (message) =>
          message &&
          (message.role === "user" || message.role === "assistant") &&
          typeof message.content === "string",
      )
      .slice(-16)
      .map((message, index, all) => {
        // The newest question may use the whole input; earlier messages arrive already fitted.
        const limit = index === all.length - 1 ? MAX_INPUT_CHARS : 6000;
        const base: InMsg = { role: message.role, content: message.content.slice(0, limit) };
        if (index === all.length - 1 && message.imageDataUrl !== undefined) {
          if (message.role !== "user" || typeof message.imageDataUrl !== "string")
            throw new Error("Ungültiger Bildanhang.");
          const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(
            message.imageDataUrl,
          );
          if (!match) throw new Error("Ungültiger Bildanhang.");
          const extension = match[1].split("/")[1];
          base.attachments = validateMiraAttachments([
            {
              name: `Foto.${extension}`,
              mime: match[1],
              size:
                Math.floor((match[2].length * 3) / 4) -
                (match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0),
              dataUrl: message.imageDataUrl,
            },
          ]);
        }
        return base;
      });
    if (cleaned.length === 0) throw new Error("Keine Nachricht");
    const attachments = validateMiraAttachments(raw.attachments);
    const last = cleaned[cleaned.length - 1];
    if (last.role !== "user")
      throw new Error("Die letzte Nachricht muss eine Nutzernachricht sein.");
    if (attachments.length) {
      if (last.role !== "user" || last.attachments?.length)
        throw new Error("Anhänge nur an der letzten Nutzernachricht erlaubt.");
      last.attachments = attachments;
    }
    if (raw.generationMode === "marketplace-authoring" && last.attachments?.length)
      throw new Error(
        "App-Erstellung verarbeitet keine Dateianhänge. Beschreibe dein App-Ziel im Chat.",
      );
    const totalChars = miraInputCharacterCount(cleaned, attachments);
    if (totalChars > MAX_INPUT_CHARS) {
      throw new Error(`Eingabe zu lang (max. ${MAX_INPUT_CHARS} Zeichen insgesamt)`);
    }
    if (!raw.provider?.id) throw new Error("Kein Provider gewählt");
    const apiKey = normalizeProviderApiKey(raw.provider.apiKey);
    if (apiKey.length > MAX_API_KEY_CHARS) throw new Error("API-Key ungültig oder zu lang.");
    const provider: ProviderPayload = {
      id: raw.provider.id,
      apiKey,
      model: String(raw.provider.model ?? "").slice(0, 80),
      useSavedKey: raw.provider.useSavedKey === true,
      useSharedKey: raw.provider.useSharedKey === true,
      expectedUserId:
        typeof raw.provider.expectedUserId === "string" ? raw.provider.expectedUserId : undefined,
    };
    return {
      messages: cleaned,
      provider,
      task: String(raw.task ?? "general").slice(0, 40),
      generationMode:
        raw.generationMode === "marketplace-authoring" ? "marketplace-authoring" : "general",
      replyPreferences: normalizeMiraReplyPreferences(raw.replyPreferences),
      systemExtra: String(raw.systemExtra ?? "").slice(
        0,
        MIRA_SYSTEM_MAX_CHARS + MIRA_LOOKUP_MAX_CHARS,
      ),
    };
  })
  .handler(async ({ data, context }): Promise<SuperAiResult> => {
    const { userId } = context;
    const provider = data.provider;
    if (provider.id !== "openrouter" && provider.id !== "google") {
      throw new Error("Dieser KI-Anbieter ist in Alo nicht freigeschaltet.");
    }
    checkUserRateLimit(userId);

    const attachments = data.messages.flatMap((message) => message.attachments ?? []);
    assertMiraAttachmentProvider(provider.id, attachments);
    const marketplaceAuthoring = data.generationMode === "marketplace-authoring";
    const providerMessages = prepareMiraProviderMessages(
      data.messages,
      marketplaceAuthoring ? "" : (data.systemExtra ?? ""),
      miraTextAttachmentContext(attachments),
    );
    const baseSystem = buildMiraSystemPrompt(
      new Date(),
      marketplaceAuthoring ? buildMarketplaceMiraSystemInstructions() : "",
    );

    const preference = marketplaceAuthoring
      ? ""
      : miraReplyPreferenceInstruction(data.replyPreferences);
    const system = preference ? baseSystem + "\n\n" + preference : baseSystem;

    let apiKey = provider.apiKey;
    let sharedRemaining: number | undefined;
    if (provider.useSavedKey || provider.useSharedKey) {
      if (apiKey || (provider.useSavedKey && provider.useSharedKey))
        throw new Error("Unklare Schlüsselauswahl.");
      const sessionId = assertMiraAccountIdentity(provider.expectedUserId, userId, context.claims);
      const vault = await import("@/lib/mira-account-keys.server");
      if (provider.useSharedKey) {
        if (provider.id !== "openrouter")
          throw new Error("Nur OpenRouter Free ist gemeinsam verfügbar.");
        assertOpenRouterModelAllowed(provider.model);
        const reservation = await vault.reserveSharedOpenRouter(userId, sessionId);
        apiKey = reservation.key;
        sharedRemaining = reservation.remaining;
      } else {
        apiKey = await vault.readMiraAccountKeyForRequest(userId, sessionId, provider.id);
      }
    }
    if (!apiKey) {
      throw new Error(
        provider.id === "google"
          ? "Gemini-API-Key fehlt. Öffne die Mira-Einstellungen und trage deinen eigenen Key ein."
          : "OpenRouter-API-Key fehlt. Öffne die Mira-Einstellungen und trage deinen eigenen Key ein.",
      );
    }

    if (provider.id === "google") {
      if (!isGeminiModelMode(provider.model)) throw new Error("Gemini-Modell nicht freigegeben.");
      const response = await runGeminiChat({
        apiKey,
        messages: providerMessages,
        systemInstruction: system,
        task: data.task,
        requestedModel: provider.model,
        authoring: marketplaceAuthoring,
      });
      return {
        reply: response.reply || "Keine Antwort erhalten.",
        provider: provider.id,
        model: response.model,
        task: data.task,
      };
    }

    assertOpenRouterModelAllowed(provider.model);
    if (attachments.some((item) => item.mime.startsWith("image/"))) {
      throw new Error(
        "OpenRouter ist in Alo nur für Text und Textdateien freigeschaltet. Es wurde kein Bild gesendet.",
      );
    }
    const reply = await callOpenAICompat(
      apiKey,
      provider.model,
      system,
      providerMessages,
      marketplaceAuthoring,
    );
    return {
      reply: reply || "Keine Antwort erhalten.",
      provider: provider.id,
      model: provider.model,
      task: data.task,
      ...(sharedRemaining !== undefined ? { sharedRemaining } : {}),
    };
  });
