import {
  GatewayError,
  streamChatCompletion,
  type ChatEvent,
  type GeminiChatMessage,
} from "@lovable.dev/ai-gateway";
import { MIRA_GATEWAY_MAX_TOKENS, MIRA_GATEWAY_MODEL } from "./lovable-mira";
import { assertMiraAttachmentProvider, type MiraProviderMessage } from "./mira-attachments";

export function buildLovableMiraMessages(
  system: string,
  messages: readonly MiraProviderMessage[],
): GeminiChatMessage[] {
  assertMiraAttachmentProvider(
    "lovable",
    messages.flatMap((message) => message.attachments ?? []),
  );
  return [
    { role: "system", content: system },
    ...messages.map((message): GeminiChatMessage => {
      if (message.role === "assistant") return { role: "assistant", content: message.content };
      const images = (message.attachments ?? []).flatMap((item) =>
        item.mime.startsWith("image/") && item.dataUrl
          ? [{ type: "image_url" as const, image_url: { url: item.dataUrl } }]
          : [],
      );
      return {
        role: "user",
        content: images.length
          ? [{ type: "text", text: message.content }, ...images]
          : message.content,
      };
    }),
  ];
}

export async function collectLovableMiraReply(
  events: AsyncIterable<ChatEvent<typeof MIRA_GATEWAY_MODEL>>,
): Promise<string> {
  let reply = "";
  for await (const event of events) {
    if ("error" in event)
      throw new Error(
        "Lovable Gateway konnte die Antwort nicht abschließen. Kein automatischer Wiederholungsversuch.",
      );
    const choice = event.choices.find((item) => item.index === 0);
    if (choice?.finish_reason === "error")
      throw new Error("Lovable Gateway konnte die Antwort nicht abschließen.");
    reply += choice?.delta.content ?? "";
  }
  return reply.trim();
}

export async function runLovableMiraChat(
  system: string,
  messages: readonly MiraProviderMessage[],
  model: string,
) {
  if (model !== MIRA_GATEWAY_MODEL) throw new Error("Lovable-Gateway-Modell nicht freigegeben.");
  try {
    const events = await streamChatCompletion({
      model: MIRA_GATEWAY_MODEL,
      max_tokens: MIRA_GATEWAY_MAX_TOKENS,
      messages: buildLovableMiraMessages(system, messages),
    });
    return await collectLovableMiraReply(events);
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    if (error.httpStatus === 402)
      throw new Error(
        "Lovable Gateway: Das KI-Guthaben reicht nicht aus. Bitte prüfe das Guthaben vor einer neuen Anfrage.",
      );
    if (error.httpStatus === 429)
      throw new Error(
        "Lovable Gateway ist gerade ausgelastet. Bitte warte vor einer neuen Anfrage.",
      );
    throw new Error(
      "Lovable Gateway konnte die Anfrage nicht abschließen. Sie wird nicht automatisch erneut gesendet; bitte prüfe den Status vor einer neuen Anfrage.",
    );
  }
}
