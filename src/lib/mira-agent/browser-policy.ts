import { browserLinkPolicy } from "../browser-link-privacy";

/** The workspace only reads anonymous, ordinary HTTPS pages. No query or fragment,
 * credentials, actions, or private addresses (the server also checks its exact host allowlist). */
export function workspaceUrl(value: string): string | null {
  if (
    typeof value !== "string" ||
    value.length > 2000 ||
    !/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(value) ||
    /[\\\s?#]/.test(value) ||
    [...value].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)
  )
    return null;
  const policy = browserLinkPolicy(value);
  if (policy.kind !== "preview") return null;
  const url = new URL(policy.url);
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  // Reject ambiguous encoded separators, opaque action routes and state-changing endpoints.
  if (
    /[%\\?#]/.test(path) ||
    [...path].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
    /%2f|%5c/i.test(url.pathname) ||
    /(?:^|\/|[.:])(?:edit|delete|remove|create|update|logout|signout|sign-out|unsubscribe|subscribe|buy|pay|purchase|cart|checkout|settings|admin|api|action|special|spezial|token|password|invite|login|register|account|oauth|auth)(?:[/.:-]|$)/i.test(
      path,
    )
  )
    return null;
  return url.href;
}

export type WorkspaceDocument = {
  url: string;
  title: string;
  text: string;
  links: { href: string; text: string }[];
};

export function workspaceDocument(page: WorkspaceDocument, requested: string): WorkspaceDocument {
  const url = workspaceUrl(page.url);
  if (!url || url !== requested) throw new Error("Nicht bestätigte Browser-Adresse.");
  const origin = new URL(url).origin;
  const links = page.links.flatMap(({ href, text }) => {
    const target = workspaceUrl(href);
    if (!target || target === url || new URL(target).origin !== origin || !text.trim()) return [];
    return [{ href: target, text: text.trim().slice(0, 120) }];
  });
  return {
    url,
    title: page.title.trim().slice(0, 180) || new URL(url).hostname,
    text: page.text.slice(0, 6000),
    links: links
      .filter((link, index) => links.findIndex(({ href }) => href === link.href) === index)
      .slice(0, 20),
  };
}
