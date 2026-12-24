/** Recognize bare links with query/fragment before they can become a search. */
export function looksLikeBrowserAddress(value: string): boolean {
  const text = value.trim();
  if (/\s/.test(text)) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return true;
  if (/^(?:javascript|data|file|mailto|tel|blob|about):/i.test(text)) return true;
  return /^(?:(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*|(?:\d+\.){3}\d+|localhost|\[[0-9a-f:]+\])(?::\d+)?(?:[/?#].*)?$/i.test(
    text,
  );
}

export function normalizeBrowserAddress(value: string): string {
  const text = value.trim();
  if (
    /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ||
    /^(?:javascript|data|file|mailto|tel|blob|about):/i.test(text)
  )
    return text;
  return `https://${text}`;
}

export type BrowserLinkPolicy =
  { kind: "preview"; url: string } | { kind: "direct"; url: string } | { kind: "invalid" };

/** A public preview forwards the address to several independent services.
 * Conservatively keep parameterized, local and account-like links out of that
 * pipeline. This is not a guarantee that every remaining URL is public. */
export function browserLinkPolicy(value: string): BrowserLinkPolicy {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { kind: "invalid" };
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    return { kind: "invalid" };

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const directHost =
    !host.includes(".") ||
    host.includes(":") ||
    /^\d+(?:\.\d+){3}$/.test(host) ||
    /(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid)$/.test(host);
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return { kind: "direct", url: url.href };
  }
  const accountLike =
    /(?:^|\/)(?:login|log-in|signin|sign-in|signup|sign-up|auth|oauth2?|account|accounts|reset|reset-password|password-reset|magic-link|invite|invitation|verify|verification|callback|checkout|session|token|private)(?:\/|\.|$)/i.test(
      path,
    );
  const opaquePath = path.split("/").some((part) => /^[\w+-]{24,}$/.test(part));
  const nonstandardPort = url.port !== "";
  // YouTube's ordinary public watch IDs are not credentials. Extra parameters,
  // fragments, alternate paths or hosts still require direct opening.
  const publicVideo =
    ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host) &&
    url.pathname === "/watch" &&
    [...url.searchParams.keys()].join(",") === "v" &&
    /^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get("v") ?? "");
  if (
    directHost ||
    nonstandardPort ||
    accountLike ||
    opaquePath ||
    url.hash ||
    (url.search && !publicVideo)
  )
    return { kind: "direct", url: url.href };
  return { kind: "preview", url: url.href };
}

/** Recognize an address in a web-search prompt before forwarding the prompt. */
export function containsPrivateBrowserAddress(text: string): boolean {
  return [...text.split(/\s+/), ...(text.match(/https?:\/\/[^\s)<>]+/gi) ?? [])].some((raw) => {
    const candidate = raw.replace(/^[("'„]+|[)"',.;“]+$/g, "");
    return (
      looksLikeBrowserAddress(candidate) &&
      browserLinkPolicy(normalizeBrowserAddress(candidate)).kind !== "preview"
    );
  });
}
