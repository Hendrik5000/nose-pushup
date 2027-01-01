/** Pure helpers for chat images. Storage rules are enforced again by the database. */

export const CHAT_IMAGE_BUCKET = "chat-uploads";
export const CHAT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CHAT_IMAGE_MAX_EDGE = 1600;
/** Files at or below this size and edge length are uploaded unchanged. */
export const CHAT_IMAGE_KEEP_BYTES = 1.5 * 1024 * 1024;

export const CHAT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type ChatImageType = (typeof CHAT_IMAGE_TYPES)[number];

const EXTENSION: Record<ChatImageType, "jpg" | "png" | "webp" | "gif"> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function isChatImageType(type: string): type is ChatImageType {
  return (CHAT_IMAGE_TYPES as readonly string[]).includes(type);
}

export function chatImageExtension(type: ChatImageType): "jpg" | "png" | "webp" | "gif" {
  return EXTENSION[type];
}

export type ImageCheck = { ok: true; type: ChatImageType } | { ok: false; message: string };

export function checkChatImageInput(file: { type: string; size: number }): ImageCheck {
  if (!isChatImageType(file.type)) {
    return { ok: false, message: "Nur JPEG, PNG, WebP oder GIF sind erlaubt." };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, message: "Die Bilddatei ist leer." };
  }
  return { ok: true, type: file.type };
}

export function checkChatImageOutput(blob: { type: string; size: number }): ImageCheck {
  const base = checkChatImageInput(blob);
  if (!base.ok) return base;
  if (blob.size > CHAT_IMAGE_MAX_BYTES) {
    return { ok: false, message: "Das Bild ist größer als 5 MB." };
  }
  return base;
}

/** Scale to fit into max x max while keeping the aspect ratio. Never upscales. */
export function fitWithin(
  width: number,
  height: number,
  max: number = CHAT_IMAGE_MAX_EDGE,
): { width: number; height: number; scaled: boolean } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0, scaled: false };
  const longest = Math.max(width, height);
  if (longest <= max)
    return { width: Math.round(width), height: Math.round(height), scaled: false };
  const factor = max / longest;
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
    scaled: true,
  };
}

/** Animated GIFs are never re-encoded; everything else is resized when large. */
export function needsReencode(
  type: ChatImageType,
  size: number,
  width: number,
  height: number,
): boolean {
  if (type === "image/gif") return false;
  return size > CHAT_IMAGE_KEEP_BYTES || fitWithin(width, height).scaled;
}

export type ChatTarget = { kind: "room" | "dm"; id: string };

export function chatImagePath(
  userId: string,
  target: ChatTarget,
  fileId: string,
  type: ChatUploadType,
): string {
  const scope = `${target.kind === "room" ? "room" : "conv"}-${target.id}`;
  const extension =
    type === "application/pdf" ? "pdf" : type === "text/plain" ? "txt" : chatImageExtension(type);
  return `${userId}/${scope}/${fileId}.${extension}`.toLowerCase();
}

const PATH_PATTERN =
  /^[0-9a-f-]{36}\/(conv|room)-[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;

export function isChatImagePath(path: unknown): path is string {
  return typeof path === "string" && PATH_PATTERN.test(path);
}

/** Other files. They are only offered once the database accepts them, too. */
export const CHAT_FILE_TYPES = ["application/pdf", "text/plain"] as const;
export type ChatFileType = (typeof CHAT_FILE_TYPES)[number];
export type ChatUploadType = ChatImageType | ChatFileType;

const FILE_PATH_PATTERN = /^[0-9a-f-]{36}\/(conv|room)-[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|txt)$/;

export function isChatUploadPath(path: unknown): path is string {
  return isChatImagePath(path) || (typeof path === "string" && FILE_PATH_PATTERN.test(path));
}

/** Goes by the content, not by the name: a renamed file is not sent as something else. */
export function checkChatFile(
  file: { name: string; size: number },
  start: Uint8Array,
): { ok: true; type: ChatFileType } | { ok: false; message: string } {
  if (!(file.size > 0)) return { ok: false, message: "Die Datei ist leer." };
  if (file.size > CHAT_IMAGE_MAX_BYTES)
    return { ok: false, message: "Die Datei ist größer als 5 MB." };
  const pdf = String.fromCharCode(...start.slice(0, 5)) === "%PDF-";
  if (/\.pdf$/i.test(file.name) && pdf) return { ok: true, type: "application/pdf" };
  if (/\.txt$/i.test(file.name) && !pdf && !start.includes(0))
    return { ok: true, type: "text/plain" };
  return { ok: false, message: "Nur PDF- und Textdateien (.txt) sind erlaubt." };
}

export function safeImageName(name: string): string {
  const cleaned = Array.from(name)
    .filter((char) => char.charCodeAt(0) > 31 && char !== "\\" && char !== "/")
    .join("")
    .trim();
  return (cleaned || "Bild").slice(0, 200);
}
