import { isMiraReplyPreferences, miraReplyPreferenceInstruction } from "./mira-reply-preferences";

export type NativeMiraReplyStyleStatus = "account" | "default" | "unavailable";
type Result = { data: unknown; error: unknown };

/** Use only the already verified request's own preference. Invalid or unavailable
 * data never enters the system prompt. Normal chat remains available. */
export async function nativeMiraReplyStyle(
  owner: string,
  read: (owner: string) => PromiseLike<Result>,
): Promise<{ status: NativeMiraReplyStyleStatus; instruction: string }> {
  try {
    const result = await read(owner);
    if (result.error) return { status: "unavailable", instruction: "" };
    if (result.data === null) return { status: "default", instruction: "" };
    if (!result.data || typeof result.data !== "object" || Array.isArray(result.data))
      return { status: "unavailable", instruction: "" };
    const row = result.data as Record<string, unknown>;
    if (row.user_id !== owner || row.key !== "mira-reply" || !isMiraReplyPreferences(row.value))
      return { status: "unavailable", instruction: "" };
    return {
      status: "account",
      instruction: miraReplyPreferenceInstruction(row.value),
    };
  } catch {
    return { status: "unavailable", instruction: "" };
  }
}
