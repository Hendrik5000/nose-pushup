import { resolveSupabaseBackendScope } from "../integrations/supabase/backendScope";
import type { AloPublicBackend } from "../integrations/supabase/publicBackendConfig";

/** Never send an admin/secret key to a public-profile endpoint. A signed
 * Supabase legacy JWT may be used here only when its advertised role is anon;
 * Supabase still validates its own signature. */
function isPublicKey(key: string) {
  if (key.startsWith("sb_publishable_")) return key.length > "sb_publishable_".length;
  try {
    const parts = key.split(".");
    if (parts.length !== 3 || !parts[1]) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      role?: unknown;
    };
    return payload.role === "anon";
  } catch {
    return false;
  }
}

/** Select the same reviewed public project as the rest of Alo; never fall back
 * to unrelated managed environment URLs or to a service role. */
export function resolvePublicProfileBackend(config: Readonly<AloPublicBackend>) {
  const { url, key, projectId, backend } = config;
  if (!url || !key) return null;
  const fixture =
    backend === "lovable" &&
    projectId === "alo-browser-test" &&
    url === "https://alo-browser-test.invalid" &&
    key === "browser-test-key";
  if (!fixture && (!resolveSupabaseBackendScope({ projectId, url }) || !isPublicKey(key)))
    return null;
  return { url, key };
}

/** Reject an invalid address; never truncate it into a different public profile. */
export function publicProfileSlug(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 60 ? trimmed : "";
}
