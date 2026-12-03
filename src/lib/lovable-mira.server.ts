import {
  GatewayError,
  streamChatCompletion,
  type ChatEvent,
  type GeminiChatMessage,
} from "@lovable.dev/ai-gateway";
import {
  openAiAttachmentParts,
  type MiraProviderMessage,
} from "@/lib/mira-attachments";

export const LOVABLE_MIRA_MODEL = "google/gemini-3-flash-preview" as const;

type LovableChatEvent = ChatEvent<typeof LOVABLE_MIRA_MODEL>;

export function buildLovableMiraMessages(
  system: string,
  messages: readonly MiraProviderMessage[],
): GeminiChatMessage[] {
  return [
    { role: "system", content: system },
    ...messages.map((message): GeminiChatMessage => {
      const images = message.role === "user" ? openAiAttachmentParts(message.attachments ?? []) : [];
      return {
        role: message.role,
        content: images.length
          ? [{ type: "text", text: message.content }, ...images]
          : message.content,
      };
    }),
  ];
}

export function extractLovableChatText(event: LovableChatEvent): string {
  if (!("object" in event) || event.object !== "chat.completion.chunk") return "";
  return event.choices
    .map((choice) => [choice.delta.content ?? "", choice.delta.refusal ?? ""].join(""))
    .join("");
}

export function safeLovableGatewayError(error: unknown): Error {
  if (error instanceof GatewayError) {
    switch (error.code) {
      case "payment_required":
        return new Error(
          "Das Lovable-Guthaben reicht nicht aus. Deine Eingabe bleibt erhalten; lade Guthaben auf oder wähle einen anderen aktivierten Anbieter.",
        );
      case "rate_limited":
        return new Error(
          "Das Lovable Gateway ist gerade ausgelastet. Deine Eingabe bleibt erhalten; bitte warte kurz und sende bewusst erneut.",
        );
      case "authentication_error":
      case "configuration_error":
        return new Error(
          "Das Lovable Gateway ist derzeit nicht verbunden. Deine Eingabe bleibt erhalten; bitte versuche es später erneut.",
        );
      case "permission_denied":
        return new Error(
          "Das Lovable Gateway ist für dieses Projekt nicht freigegeben. Deine Eingabe bleibt erhalten; wähle einen anderen aktivierten Anbieter oder prüfe die Projekt-Freigaben.",
        );
      case "request_rejected":
        return new Error(
          "Das Lovable Gateway konnte diese Anfrage nicht verarbeiten. Deine Eingabe bleibt erhalten; kürze sie oder entferne nicht unterstützte Anhänge.",
        );
      case "network_error":
      case "timeout":
      case "operation_failed":
        return new Error(
          "Die Verbindung zum Lovable Gateway wurde unterbrochen oder der Ausgang ist unklar. Deine Eingabe bleibt erhalten; prüfe den Verlauf, bevor du bewusst erneut sendest.",
        );
      default:
        break;
    }
  }
  return new Error(
    "Das Lovable Gateway konnte keine Antwort liefern. Deine Eingabe bleibt erhalten; bitte versuche es bewusst erneut.",
  );
}

export async function runLovableMiraChat({
  system,
  messages,
}: {
  system: string;
  messages: readonly MiraProviderMessage[];
}): Promise<{ reply: string; model: string }> {
  try {
    const stream = await streamChatCompletion({
      model: LOVABLE_MIRA_MODEL,
      messages: buildLovableMiraMessages(system, messages),
    });
    let reply = "";
    let model: string = LOVABLE_MIRA_MODEL;
    for await (const event of stream) {
      if ("object" in event && event.object === "chat.completion.chunk") model = event.model;
      reply += extractLovableChatText(event);
    }
    return { reply: reply.trim(), model };
  } catch (error) {
    throw safeLovableGatewayError(error);
  }
}
