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

/** An incoming OS share has no Alo account yet. Bind it at the first authenticated view. */
export function readSharedIn(owner: string): SharedIn | null {
  if (!owner) return null;
  try {
    const value = JSON.parse(window.sessionStorage.getItem(SHARED_IN_KEY) ?? "null") as
      (SharedIn & { owner?: string }) | null;
    if (
      !value ||
      typeof value.title !== "string" ||
      value.title.length > 200 ||
      typeof value.text !== "string" ||
      !value.text ||
      value.text.length > SHARED_IN_LIMIT
    )
      return null;
    if (value.owner !== undefined && value.owner !== owner) {
      clearSharedIn();
      return null;
    }
    const payload = { title: value.title, text: value.text, cut: value.cut === true };
    if (value.owner === undefined)
      window.sessionStorage.setItem(SHARED_IN_KEY, JSON.stringify({ ...payload, owner }));
    return payload;
  } catch {
    return null;
  }
}

/** Text the user put in by hand takes the same way as text from another app. */
export function keepSharedIn(owner: string, text: string): SharedIn | null {
  const shared = joinSharedIn("", text, "");
  if (!owner || !shared.text) return null;
  try {
    window.sessionStorage.setItem(SHARED_IN_KEY, JSON.stringify({ ...shared, owner }));
  } catch {
    /* Then it lasts as long as the page is open. */
  }
  return shared;
}

/** Where the first link leads, without the parts nobody reads. */
export function sharedInHost({ text }: SharedIn): string {
  const link = /https?:\/\/\S+/.exec(text)?.[0];
  if (!link || !URL.canParse(link)) return "";
  return new URL(link).hostname.replace(/^www\./, "");
}

export function clearSharedIn() {
  try {
    window.sessionStorage.removeItem(SHARED_IN_KEY);
  } catch {
    /* Nothing was kept then either. */
  }
}
