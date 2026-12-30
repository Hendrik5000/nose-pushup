import { ALO_PUBLIC_BACKEND } from "../integrations/supabase/publicBackendConfig";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveAloAdminBackend } from "@/integrations/supabase/adminBackend.server";

export type MiraAccountProvider = "google" | "openrouter";
export function isMiraAccountProvider(value: unknown): value is MiraAccountProvider {
  return value === "google" || value === "openrouter";
}
export type MiraAccountKeyMetadata = {
  provider: MiraAccountProvider;
  updatedAt: string;
  enabled: boolean;
};
type FreeStatus = { available: boolean; remaining: number; limit: number };
export type MiraAccountKeyStatus = {
  available: boolean;
  unavailableReason?: "not-enabled" | "server-not-configured" | "unreachable";
  providers: MiraAccountKeyMetadata[];
  shared: FreeStatus;
};
const unavailableFree: FreeStatus = { available: false, remaining: 0, limit: 50 };

function independentBackend() {
  return ALO_PUBLIC_BACKEND.backend === "supabase";
}
export function miraAccountKeyringEnabled(): boolean {
  return independentBackend() && process.env.MIRA_ACCOUNT_KEYRING_ENABLED === "true";
}
function sharedFreeKey(): string | null {
  if (!independentBackend() || process.env.ALO_SHARED_OPENROUTER_ENABLED !== "true") return null;
  const key = process.env.ALO_SHARED_OPENROUTER_KEY ?? "";
  return /^sk-or-[a-zA-Z0-9_-]+$/.test(key) && key.length <= 500 ? key : null;
}
function requireKeyring() {
  if (!miraAccountKeyringEnabled()) {
    throw new Error("Die Kontospeicherung für KI-Schlüssel ist noch nicht verfügbar.");
  }
}
function keyringFailure(): Error {
  return new Error("Alos Schlüsselspeicher ist gerade nicht erreichbar. Bitte versuche es erneut.");
}
// The active, isolated target has these reviewed RPCs but generated types remain legacy until cutover.
async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (
    supabaseAdmin.rpc as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: unknown }>
  )(name, args);
  if (error) throw keyringFailure();
  return data;
}
function owner(userId: string, sessionId: string) {
  return { p_account: userId, p_session: sessionId };
}
async function getSharedFreeStatus(userId: string, sessionId: string): Promise<FreeStatus> {
  if (!sharedFreeKey()) return unavailableFree;
  try {
    const data = (await rpc("alo_openrouter_free_status", owner(userId, sessionId))) as {
      remaining?: unknown;
      limit?: unknown;
    } | null;
    if (
      data?.limit !== 50 ||
      typeof data.remaining !== "number" ||
      !Number.isInteger(data.remaining) ||
      data.remaining < 0 ||
      data.remaining > 50
    )
      return unavailableFree;
    return { available: true, remaining: data.remaining, limit: 50 };
  } catch {
    return unavailableFree;
  }
}
export async function listMiraAccountKeys(
  userId: string,
  sessionId: string,
): Promise<MiraAccountKeyStatus> {
  const shared = await getSharedFreeStatus(userId, sessionId);
  if (!miraAccountKeyringEnabled()) {
    return { available: false, unavailableReason: "not-enabled", providers: [], shared };
  }
  // Confirm the server-only credential is present for the selected project.
  // Never send the credential, URL, raw error, or project identifiers to the browser.
  if (
    !resolveAloAdminBackend({
      backend: ALO_PUBLIC_BACKEND.backend,
      projectId: ALO_PUBLIC_BACKEND.projectId,
      url: ALO_PUBLIC_BACKEND.url,
      legacyKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      externalKey: process.env.ALO_EXTERNAL_SUPABASE_SERVICE_ROLE_KEY,
    })
  ) {
    return { available: false, unavailableReason: "server-not-configured", providers: [], shared };
  }
  let data: unknown;
  try {
    data = await rpc("mira_account_key_status", owner(userId, sessionId));
  } catch {
    return { available: false, unavailableReason: "unreachable", providers: [], shared };
  }
  if (!Array.isArray(data)) {
    return { available: false, unavailableReason: "unreachable", providers: [], shared };
  }
  const providers: MiraAccountKeyMetadata[] = data.flatMap((row: unknown) => {
    if (!row || typeof row !== "object") return [];
    const r = row as Record<string, unknown>;
    return isMiraAccountProvider(r.provider) &&
      typeof r.updated_at === "string" &&
      typeof r.enabled === "boolean"
      ? [{ provider: r.provider, updatedAt: r.updated_at, enabled: r.enabled }]
      : [];
  });
  return { available: true, providers, shared };
}
export async function saveMiraAccountKey(
  userId: string,
  sessionId: string,
  provider: MiraAccountProvider,
  key: string,
) {
  requireKeyring();
  await rpc("mira_account_key_save", {
    ...owner(userId, sessionId),
    p_provider: provider,
    p_value: key,
  });
  return listMiraAccountKeys(userId, sessionId);
}
export async function deleteMiraAccountKey(
  userId: string,
  sessionId: string,
  provider: MiraAccountProvider,
) {
  requireKeyring();
  await rpc("mira_account_key_delete", { ...owner(userId, sessionId), p_provider: provider });
  return listMiraAccountKeys(userId, sessionId);
}
export async function setMiraAccountKeyEnabled(
  userId: string,
  sessionId: string,
  provider: MiraAccountProvider,
  enabled: boolean,
) {
  requireKeyring();
  const changed = await rpc("mira_account_key_set_enabled", {
    ...owner(userId, sessionId),
    p_provider: provider,
    p_enabled: enabled,
  });
  if (changed !== true) throw keyringFailure();
  return listMiraAccountKeys(userId, sessionId);
}
/** Internal provider dispatch only. Never return the result in a user-facing server function. */
export async function readMiraAccountKeyForRequest(
  userId: string,
  sessionId: string,
  provider: MiraAccountProvider,
) {
  requireKeyring();
  const data = await rpc("mira_account_key_use", {
    ...owner(userId, sessionId),
    p_provider: provider,
  });
  if (typeof data !== "string" || !data)
    throw new Error("Für diesen Anbieter ist kein aktiver Schlüssel im Konto gespeichert.");
  return data;
}
/** Only reserve a strictly free, server-selected OpenRouter request. No fallback or automatic retry. */
export async function reserveSharedOpenRouter(userId: string, sessionId: string) {
  const key = sharedFreeKey();
  if (!key) throw new Error("OpenRouter Free ist für Alo noch nicht eingerichtet.");
  const data = (await rpc("alo_openrouter_free_reserve", owner(userId, sessionId))) as {
    allowed?: unknown;
    reason?: unknown;
    remaining?: unknown;
  } | null;
  if (data?.allowed !== true) {
    throw new Error(
      data?.reason === "daily"
        ? "Das gemeinsame OpenRouter-Free-Tageslimit ist erreicht. Morgen (UTC) sind wieder kostenlose Anfragen möglich."
        : "OpenRouter Free hat gerade sein gemeinsames Minutenlimit erreicht. Bitte kurz warten.",
    );
  }
  if (
    typeof data.remaining !== "number" ||
    !Number.isInteger(data.remaining) ||
    data.remaining < 0 ||
    data.remaining > 49
  )
    throw keyringFailure();
  return { key, remaining: data.remaining };
}
