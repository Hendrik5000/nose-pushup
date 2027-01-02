import { PROMPT_LIMIT, promptValid } from "./native-prompt-shelf";

export const CAPTURE_TITLE_LIMIT = 150;
export const CAPTURE_FOLDER_LIMIT = 60;
const oneLine = (s) => typeof s === "string" && !/[\x00-\x1f\x7f]/.test(s);
const allowedUrl = (v) => {
  if (!v) return true;
  if (!/^https?:\/\/[^\s]+$/i.test(v) || /[\x00-\x20\x7f\\]/.test(v)) return false;
  try {
    const url = new URL(v);
    return /^(https?:)$/.test(url.protocol) && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
};

/** Local Sharebox capture, no URL fetch, opening, or provider. Never truncate a draft. */
export function captureDraft({ title, text, url, tag }) {
  if (![title, text, url, tag].every((v) => typeof v === "string"))
    return { valid: false, error: "Eingaben prüfen." };
  if (
    !oneLine(title) ||
    title.length > CAPTURE_TITLE_LIMIT ||
    !oneLine(tag) ||
    tag.length > CAPTURE_FOLDER_LIMIT
  )
    return { valid: false, error: "Titel: maximal 150 Zeichen; Ordner: maximal 60, einzeilig." };
  const cleanUrl = url.trim();
  if (!allowedUrl(cleanUrl))
    return {
      valid: false,
      error: "Bitte einen vollständigen http-/https-Link ohne Zugangsdaten eingeben.",
    };
  if (!title.trim() && !text.trim() && !cleanUrl) return { valid: false, error: "" };
  const content = [text, cleanUrl].filter(Boolean).join("\n\n");
  if (content.length > PROMPT_LIMIT || !promptValid(content))
    return {
      valid: false,
      error: "Text und Link zusammen: maximal 2.000 Zeichen. Dein Entwurf bleibt erhalten.",
    };
  return {
    valid: true,
    entry: { title: title.trim() || "Unbenannt", text: content, tag: tag.trim() },
    length: content.length,
  };
}
