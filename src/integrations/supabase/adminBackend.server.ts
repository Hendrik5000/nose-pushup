// Server-only configuration guard. These constants identify the two authorized Alo projects.
const legacyRef = "dbnlybjlswuvxrccgqah";
const externalRef = "brbysefwzeokuelybkro";

type AdminBackendEnv = {
  backend?: string;
  projectId?: string;
  url?: string;
  legacyKey?: string;
  externalKey?: string;
};

function projectRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.port ||
      target.username ||
      target.password ||
      target.pathname !== "/" ||
      target.search ||
      target.hash
    )
      return null;
    return /^([a-z0-9]+)\.supabase\.co$/.exec(target.hostname)?.[1] ?? null;
  } catch {
    return null;
  }
}

// JWT claims are only a project/role configuration check; Supabase still authenticates the
// credential. New opaque server secrets are configured in distinct platform secret slots.
function isServerKey(key: string | undefined, ref: string): key is string {
  if (!key || key.trim() !== key) return false;
  if (/^sb_secret_[a-zA-Z0-9_-]+$/.test(key)) return true;
  try {
    const parts = key.split(".");
    if (parts.length !== 3 || !parts[2]) return false;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims.ref === ref && claims.role === "service_role";
  } catch {
    return false;
  }
}

export function resolveAloAdminBackend(
  env: AdminBackendEnv,
): { url: string; key: string; mode: "lovable" | "supabase" } | null {
  const ref = projectRef(env.url);
  if (!ref || (env.projectId && env.projectId !== ref)) return null;
  if ((!env.backend || env.backend === "lovable") && ref === legacyRef) {
    if (!isServerKey(env.legacyKey, legacyRef)) return null;
    return { url: "https://" + legacyRef + ".supabase.co", key: env.legacyKey, mode: "lovable" };
  }
  if (env.backend === "supabase" && ref === externalRef) {
    // Never use Lovable's old managed server credential for the independent project.
    if (!isServerKey(env.externalKey, externalRef) || env.externalKey === env.legacyKey)
      return null;
    return {
      url: "https://" + externalRef + ".supabase.co",
      key: env.externalKey,
      mode: "supabase",
    };
  }
  return null;
}
