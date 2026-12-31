const normalizePathname = (path: string) => {
  const pathname = path.split(/[?#]/, 1)[0] || "/";
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
};

const normalizeHash = (hash: string) => {
  const value = hash.trim();
  if (!value) return "";
  return value.startsWith("#") ? value : `#${value}`;
};

/** Avoid marking a quick action current when the main menu has the same destination. */
export function isAloSidebarLinkCurrent(
  href: string,
  pathname: string,
  hash = "",
  isQuickAction = false,
  hasMatchingMainEntry = false,
): boolean {
  return (
    isAloSidebarDestinationActive(href, pathname, hash) && (!isQuickAction || !hasMatchingMainEntry)
  );
}

/** Match an internal route or fragment against the router's current location. */
export function isAloSidebarDestinationActive(href: string, pathname: string, hash = ""): boolean {
  if (href.startsWith("#")) return normalizeHash(hash) === normalizeHash(href);
  if (!href.startsWith("/")) return false;

  // A link to one part of a page is current only while that part is open.
  const part = href.indexOf("#");
  if (part >= 0 && normalizeHash(hash) !== href.slice(part)) return false;

  const currentPathname = normalizePathname(pathname);
  const targetPathname = normalizePathname(href);
  return (
    currentPathname === targetPathname ||
    (targetPathname !== "/" && currentPathname.startsWith(`${targetPathname}/`))
  );
}
