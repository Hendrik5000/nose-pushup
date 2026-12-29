/** Text or a link another app handed to Alo. It stays in this window until the user decides. */
export type SharedIn = { title: string; text: string; cut: boolean };

export const SHARED_IN_PATH = "/shared";
export const SHARED_IN_KEY = "alo-shared-in";
export const SHARED_IN_LIMIT = 20_000;

/** Apps fill the three fields differently; the same line is never kept twice. */
export function joinSharedIn(title: string, text: string, url: string): SharedIn {
  const name = title.trim().replace(/\s+/g, " ").slice(0, 200);
  const parts = [text.trim(), url.trim()].filter(Boolean);
  const body = (parts.length === 2 && parts[0].includes(parts[1]) ? parts.slice(0, 1) : parts).join(
    "\n",
  );
  const whole = body || name;
  return {
    title: name || whole.split("\n")[0].slice(0, 200),
    text: whole.slice(0, SHARED_IN_LIMIT),
    cut: whole.length > SHARED_IN_LIMIT,
  };
}

/** The title is only worth a line of its own when the text does not say it already. */
export function sharedInMessage({ title, text }: SharedIn): string {
  return text.includes(title) ? text : `${title}\n${text}`;
}

/** Tasks show their title only, so a link has to stand in it. */
export function sharedInTask({ title, text }: SharedIn): string {
  const link = /https?:\/\/\S+/.exec(text)?.[0] ?? "";
  return title.includes(link) ? title : `${title} ${link}`;
}

export function readSharedIn(): SharedIn | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(SHARED_IN_KEY) ?? "null") as SharedIn;
    return value && typeof value.title === "string" && typeof value.text === "string" && value.text
      ? { title: value.title, text: value.text, cut: value.cut === true }
      : null;
  } catch {
    return null;
  }
}

export function clearSharedIn() {
  try {
    window.sessionStorage.removeItem(SHARED_IN_KEY);
  } catch {
    /* Nothing was kept then either. */
  }
}
