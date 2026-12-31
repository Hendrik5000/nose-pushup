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
