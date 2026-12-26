/** Only the numeric ID, never message text, author, access code or URL. */
export async function copyLeitstelleMessageId(
  id: number,
  clipboard: Pick<Clipboard, "writeText"> | undefined,
): Promise<boolean> {
  if (!Number.isSafeInteger(id) || id <= 0 || !clipboard) return false;
  try {
    await clipboard.writeText(String(id));
    return true;
  } catch {
    return false;
  }
}
