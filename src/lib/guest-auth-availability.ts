/** A new guest sign-in requires both the Supabase auth toggle and the database protection marker. */
export async function canShowGuestSignIn(
  mode: "lovable" | "supabase" | "unavailable",
  backend: { url?: string; key?: string },
  signal?: AbortSignal,
  request: typeof fetch = fetch,
): Promise<boolean> {
  if (mode === "lovable") return true;
  if (mode !== "supabase" || !backend.url || !backend.key) return false;
  try {
    const url = new URL(backend.url);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const init = { headers: { apikey: backend.key }, signal, cache: "no-store" as const };
    const [settings, guard] = await Promise.all([
      request(new URL("/auth/v1/settings", url), init),
      request(new URL("/rest/v1/rpc/alo_guest_access_ready", url), init),
    ]);
    if (!settings.ok || !guard.ok) return false;
    const config: unknown = await settings.json();
    const ready: unknown = await guard.json();
    return (
      ready === true &&
      typeof config === "object" &&
      config !== null &&
      "external" in config &&
      typeof config.external === "object" &&
      config.external !== null &&
      "anonymous_users" in config.external &&
      config.external.anonymous_users === true &&
      (!("disable_signup" in config) || config.disable_signup !== true)
    );
  } catch {
    return false;
  }
}
