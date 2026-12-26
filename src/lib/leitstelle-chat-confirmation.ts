import type { LeitstelleChatMessage } from "./leitstelle-chat-core";

type Draft = { text: string; replyTo: number | null };

/** A successful transport alone is not a confirmed delivery of the submitted draft. */
export function confirmedLeitstelleSend(
  value: unknown,
  draft: Draft,
): LeitstelleChatMessage | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  if (result.ok !== true || typeof result.duplicate !== "boolean") return null;
  if (!result.message || typeof result.message !== "object") return null;
  const m = result.message as Record<string, unknown>;
  if (
    typeof m.id !== "number" ||
    !Number.isSafeInteger(m.id) ||
    m.id <= 0 ||
    typeof m.member !== "string" ||
    !m.member.trim() ||
    typeof m.sender !== "string" ||
    !m.sender.trim() ||
    m.senderType !== "account" ||
    m.text !== draft.text ||
    m.replyTo !== draft.replyTo ||
    (typeof m.replyTo === "number" &&
      (m.replyTo <= 0 || m.replyTo >= m.id || !Number.isSafeInteger(m.replyTo))) ||
    typeof m.created !== "number" ||
    !Number.isSafeInteger(m.created) ||
    m.created < 0 ||
    !Number.isFinite(new Date(m.created).getTime())
  )
    return null;
  return m as LeitstelleChatMessage;
}
