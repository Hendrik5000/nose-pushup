import { resolveSupabaseBackendScope } from "./backendScope";
import { authRedirectHref } from "../../lib/safe-next";

export type AloOAuthProvider = "google" | "apple";
type AuthConfig = {
  mode: "lovable" | "supabase" | "unavailable";
  providers: readonly AloOAuthProvider[];
  flowType: "implicit" | "pkce";
};

const migrationTarget = "supabase:brbysefwzeokuelybkro";

export function resolveAloAuthConfig(config: {
  backend?: string;
  providers?: string;
  projectId?: string;
  url?: string;
}): AuthConfig {
  const scope = resolveSupabaseBackendScope(config);
  if (!config.backend || config.backend === "lovable") {
    // Never pass tokens created by Lovable Cloud to the new independent project.
    if (
      scope === migrationTarget ||
      config.projectId?.trim().toLowerCase() === migrationTarget.slice(9) ||
      resolveSupabaseBackendScope({ url: config.url }) === migrationTarget
    ) {
      return { mode: "unavailable", providers: [], flowType: "pkce" };
    }
    return { mode: "lovable", providers: ["google", "apple"], flowType: "implicit" };
  }
  if (config.backend !== "supabase" || scope !== migrationTarget) {
    return { mode: "unavailable", providers: [], flowType: "pkce" };
  }
  const enabled = new Set((config.providers ?? "").split(",").map((part) => part.trim()));
  const providers = (["google", "apple"] as const).filter((provider) => enabled.has(provider));
  return { mode: "supabase", providers, flowType: "pkce" };
}

const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
export const ALO_AUTH_CONFIG = resolveAloAuthConfig({
  backend: env?.VITE_ALO_AUTH_BACKEND,
  providers: env?.VITE_ALO_OAUTH_PROVIDERS,
  projectId: env?.VITE_SUPABASE_PROJECT_ID,
  url: env?.VITE_SUPABASE_URL,
});

export function aloOAuthRedirect(origin: string, next: unknown): string {
  return new URL(authRedirectHref(next), origin).href;
}
