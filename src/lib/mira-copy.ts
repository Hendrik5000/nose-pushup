export type MiraCopyResult = "copied" | "failed";

type ClipboardWriter = {
  writeText: (text: string) => Promise<void>;
};

export async function copyMiraText(
  text: string,
  clipboard?: ClipboardWriter | null,
): Promise<MiraCopyResult> {
  try {
    if (!clipboard || typeof clipboard.writeText !== "function") return "failed";
    await clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
