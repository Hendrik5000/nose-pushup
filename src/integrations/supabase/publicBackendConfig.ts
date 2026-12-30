/** Reviewed public release configuration. Never include a service-role key here.
 * Lovable's managed build may inject unrelated generic VITE_SUPABASE_* values.
 * A production release uses one explicit tuple, while local development and
 * the isolated browser fixture keep their own configuration.
 */
export type AloPublicBackend = {
  backend?: string;
  providers?: string;
  projectId?: string;
  url?: string;
  key?: string;
};

const RELEASE: Readonly<AloPublicBackend> = Object.freeze({
  backend: "supabase",
  providers: "google",
  projectId: "brbysefwzeokuelybkro",
  url: "https://brbysefwzeokuelybkro.supabase.co",
  key: "sb_publishable_1VjnlO9HEBC7Dca-RbAHvg_qb8C71v7",
});

export function resolveAloPublicBackend(
  environment: AloPublicBackend,
  production: boolean,
): Readonly<AloPublicBackend> {
  const isolatedFixture =
    environment.projectId === "alo-browser-test" &&
    environment.url === "https://alo-browser-test.invalid" &&
    environment.key === "browser-test-key" &&
    environment.backend === "lovable";
  if (production && !isolatedFixture) return RELEASE;
  return Object.freeze({ ...environment });
}

const vite = (
  import.meta as ImportMeta & {
    env?: {
      PROD?: boolean;
      VITE_ALO_AUTH_BACKEND?: string;
      VITE_ALO_OAUTH_PROVIDERS?: string;
      VITE_SUPABASE_PROJECT_ID?: string;
      VITE_SUPABASE_URL?: string;
      VITE_SUPABASE_PUBLISHABLE_KEY?: string;
    };
  }
).env;

// Only public coordinates are resolved here. Server secrets are selected separately.
export const ALO_PUBLIC_BACKEND = resolveAloPublicBackend(
  {
    backend: vite?.VITE_ALO_AUTH_BACKEND,
    providers: vite?.VITE_ALO_OAUTH_PROVIDERS,
    projectId:
      vite?.VITE_SUPABASE_PROJECT_ID ||
      (typeof process !== "undefined" ? process.env.SUPABASE_PROJECT_ID : undefined),
    url:
      vite?.VITE_SUPABASE_URL ||
      (typeof process !== "undefined" ? process.env.SUPABASE_URL : undefined),
    key:
      vite?.VITE_SUPABASE_PUBLISHABLE_KEY ||
      (typeof process !== "undefined" ? process.env.SUPABASE_PUBLISHABLE_KEY : undefined),
  },
  vite?.PROD === true ||
    (typeof location !== "undefined" && location.hostname === "alo-web.lovable.app") ||
    (typeof process !== "undefined" && process.env.NODE_ENV === "production"),
);
