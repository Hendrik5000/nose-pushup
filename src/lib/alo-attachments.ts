export type AloAttachment = { name: string; type: string; data: string };
/** Shared room payloads are untrusted. Never render arbitrary URLs or active documents as downloads. */
export function readAttachment(value: unknown): AloAttachment | null {
  if (!value || typeof value !== "object") return null;
  const a = value as Partial<AloAttachment>;
  if (typeof a.name !== "string" || typeof a.type !== "string" || typeof a.data !== "string")
    return null;
  if (
    !/^(image\/(png|jpeg|webp|gif)|audio\/(webm|ogg|mp4|mpeg|wav)|application\/pdf|text\/plain)(;codecs=[a-zA-Z0-9, .-]+)?$/.test(
      a.type,
    )
  )
    return null;
  const prefix = `data:${a.type};base64,`;
  if (
    !a.data.startsWith(prefix) ||
    a.data.length > 1500000 ||
    !validBase64(a.data.slice(prefix.length).replace(/[\r\n]/g, ""))
  )
    return null;
  return {
    name: safeAttachmentName(Array.from(a.name.slice(0, 480)).slice(0, 240).join("")),
    type: a.type,
    data: a.data,
  };
}

/** The original stored name is not rewritten; only the browser's download name is sanitized. */
export function safeAttachmentName(value: string): string {
  return (
    Array.from(value)
      .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
      .join("")
      .replace(/[<>:"/\\|?*]/g, "_")
      .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
      .trim()
      .replace(/^\.+|\.+$/g, "")
      .trim() || "Datei"
  );
}

function attachmentPayload(attachment: AloAttachment): string {
  return attachment.data.slice(`data:${attachment.type};base64,`.length).replace(/[\r\n]/g, "");
}

function validBase64(payload: string): boolean {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload)) return false;
  return payload.endsWith("=") ? payload.length % 4 === 0 : payload.length % 4 !== 1;
}

export function attachmentByteLength(attachment: AloAttachment): number {
  return Math.floor((attachmentPayload(attachment).replace(/=+$/, "").length * 6) / 8);
}

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Byte`;
  const format = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${format.format(Math.floor((bytes / 1024) * 10) / 10)} KB`;
  return `${format.format(Math.floor((bytes / (1024 * 1024)) * 10) / 10)} MB`;
}

export const ATTACHMENT_TEXT_PREVIEW_BYTES = 4096;
/** Decode only a bounded prefix. The caller must render this string as text, never HTML. */
export function attachmentTextPreview(
  attachment: AloAttachment,
): { text: string; truncated: boolean } | null {
  if (attachment.type !== "text/plain") return null;
  const bytes = attachmentByteLength(attachment);
  const payload = attachmentPayload(attachment);
  try {
    const binary = atob(payload.slice(0, Math.ceil(ATTACHMENT_TEXT_PREVIEW_BYTES / 3) * 4));
    const prefix = Uint8Array.from(binary.slice(0, ATTACHMENT_TEXT_PREVIEW_BYTES), (c) =>
      c.charCodeAt(0),
    );
    const truncated = bytes > ATTACHMENT_TEXT_PREVIEW_BYTES;
    return { text: new TextDecoder().decode(prefix, { stream: truncated }), truncated };
  } catch {
    return null;
  }
}

export type AttachmentKind = "document" | "image" | "audio" | "unavailable" | "none";
export type AttachmentFilter = "all" | AttachmentKind;

export function getAttachmentKind(value: unknown): AttachmentKind {
  if (value == null) return "none";
  const attachment = readAttachment(value);
  if (!attachment) return "unavailable";
  if (attachment.type.startsWith("image/")) return "image";
  if (attachment.type.startsWith("audio/")) return "audio";
  return "document";
}

type AttachmentRecord = { body: Record<string, unknown> };

export function filterAttachmentRecords<T extends AttachmentRecord>(
  records: readonly T[],
  filter: AttachmentFilter,
): T[] {
  return filter === "all"
    ? [...records]
    : records.filter((record) => getAttachmentKind(record.body.attachment) === filter);
}

/** Invalid/missing sources are always last; empty files are measured as zero. */
export function sortAttachmentRecords<T extends AttachmentRecord>(
  records: readonly T[],
  direction: "largest" | "smallest",
): T[] {
  return records
    .map((record, index) => {
      const attachment = readAttachment(record.body.attachment);
      return { record, index, bytes: attachment ? attachmentByteLength(attachment) : null };
    })
    .sort((a, b) => {
      if (a.bytes === null) return b.bytes === null ? a.index - b.index : 1;
      if (b.bytes === null) return -1;
      return (direction === "largest" ? b.bytes - a.bytes : a.bytes - b.bytes) || a.index - b.index;
    })
    .map(({ record }) => record);
}
