const PRODUCTION_REFS = ["dbnlybjlswuvxrccgqah", "brbysefwzeokuelybkro", "mujuqmcxhdjwgoeaphpe"];

/** Fail closed against production, even if a generic VITE setting points elsewhere. */
export function neonhainPreviewAllowed(
  backend: { url?: string; projectId?: string },
  allowedUrl: string | undefined,
  flag: string | undefined,
  production: boolean,
): boolean {
  if (production || flag !== "true" || !backend.url || !allowedUrl) return false;
  try {
    const actual = new URL(backend.url);
    const allowed = new URL(allowedUrl);
    const local = actual.hostname === "localhost" || actual.hostname === "127.0.0.1";
    const projectId = backend.projectId?.toLowerCase() ?? "";
    if (
      !local &&
      (!/^[a-z0-9]{20}$/.test(projectId) ||
        actual.hostname !== projectId + ".supabase.co" ||
        actual.port !== "")
    )
      return false;
    if (
      PRODUCTION_REFS.some(
        (ref) => actual.hostname.includes(ref) || backend.projectId?.toLowerCase() === ref,
      )
    )
      return false;
    return (
      actual.origin === allowed.origin &&
      (actual.protocol === "https:" || (local && actual.protocol === "http:")) &&
      [actual, allowed].every(
        (url) => url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password,
      )
    );
  } catch {
    return false;
  }
}

/** A separate explicit pilot switch cannot widen or reuse the staging preview guard. */
export function neonhainProductionAllowed(
  backend: { url?: string; projectId?: string },
  flag: string | undefined,
  production: boolean,
): boolean {
  const pilotRef = "brbysefwzeokuelybkro";
  if (!production || flag !== "true" || backend.projectId !== pilotRef || !backend.url)
    return false;
  try {
    const url = new URL(backend.url);
    return (
      url.origin === `https://${pilotRef}.supabase.co` &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
