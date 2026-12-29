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
