/** Only ordinary UUIDs are allowed in shareable fragment links; never titles or account IDs. */
export function isPrivateTaskLinkId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
  );
}

export function parsePrivateTaskHash(pathname: string, hash: string): string | null {
  if (pathname !== "/ai" || !hash.startsWith("#alo-aufgabe=")) return null;
  const id = hash.slice("#alo-aufgabe=".length);
  return isPrivateTaskLinkId(id) ? id : null;
}

export function privateTaskLink(origin: string, id: string): string | null {
  if (!isPrivateTaskLinkId(id)) return null;
  try {
    const url = new URL(origin);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.origin !== origin)
      return null;
    return url.origin + "/ai#alo-aufgabe=" + id;
  } catch {
    return null;
  }
}
