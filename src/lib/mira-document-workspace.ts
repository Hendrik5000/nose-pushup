import {
  checkMiraFile,
  checkMiraSelection,
  readMiraAttachments,
  validateMiraAttachments,
  type LocalMiraAttachment,
} from "./mira-attachments";

export function canEditMiraDocument(file: File): boolean {
  try {
    return ["text/plain", "text/markdown"].includes(checkMiraFile(file));
  } catch {
    return false;
  }
}

export async function readMiraDocument(file: File): Promise<string> {
  if (!canEditMiraDocument(file)) throw new Error("Nur TXT und Markdown können bearbeitet werden.");
  return (await readMiraAttachments([file]))[0].text!;
}

/** Replace the selected draft attachment, never the original on disk. */
export function replaceMiraDocument(
  items: LocalMiraAttachment[],
  original: LocalMiraAttachment,
  text: string,
): LocalMiraAttachment[] {
  if (!items.some((item) => item === original) || !canEditMiraDocument(original.file))
    throw new Error("Dieses Dokument ist nicht mehr ausgewählt.");
  const mime = checkMiraFile(original.file);
  const file = new File([text], original.file.name, { type: mime });
  validateMiraAttachments([{ name: file.name, mime, size: file.size, text }]);
  const next = items.map((item) => (item === original ? { ...item, file } : item));
  checkMiraSelection(next.map((item) => item.file));
  return next;
}

export function miraAttachmentPrompt(
  items: LocalMiraAttachment[],
  action: "summary" | "image",
  language: "de" | "en" = "de",
): string | null {
  if (!items.length) return null;
  const types = items.map(({ file }) => checkMiraFile(file));
  if (action === "image" && !types.some((type) => type.startsWith("image/"))) return null;
  if (action === "summary" && !types.some((type) => !type.startsWith("image/"))) return null;
  return action === "image"
    ? language === "en"
      ? "Describe the selected images. Distinguish visible details from uncertainty."
      : "Beschreibe die ausgewählten Bilder. Unterscheide sichtbare Details von Unsicherheiten."
    : language === "en"
      ? "Summarize the selected documents. Identify key points and flag unclear passages."
      : "Fasse die ausgewählten Dokumente zusammen. Nenne Kernaussagen und kennzeichne unklare Stellen.";
}

/** Extract representative sentences locally. No provider, storage or mutations. */
export function localDocumentDigest(text: string): string[] {
  const sentences = [
    ...new Set(
      text
        .slice(0, 10000)
        .split(/(?<=[.!?])\s+|\n+/u)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
  const counts = new Map<string, number>();
  const tokens = sentences.map((s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{5,}/gu) ?? []));
  for (const words of tokens)
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return tokens
    .map((words, index) => ({
      index,
      score: [...words].reduce((n, w) => n + (counts.get(w) ?? 1) - 1, 0) / Math.max(words.size, 1),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
    .map(({ index }) => {
      const chars = [...sentences[index]];
      return chars.length > 220 ? chars.slice(0, 219).join("") + "…" : sentences[index];
    });
}
