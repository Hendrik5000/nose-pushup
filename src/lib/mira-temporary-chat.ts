const PREFIX = "temporary-";

/** A chat that is kept nowhere: not on the device, not in the account, not in Mira's memory. */
export function temporaryMiraChatId(): string {
  return `${PREFIX}${crypto.randomUUID()}`;
}
export function isTemporaryMiraChat(sessionId: string): boolean {
  return sessionId.startsWith(PREFIX);
}
