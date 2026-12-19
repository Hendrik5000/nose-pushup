import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type MiraAccountProvider = "google" | "openrouter";
export function isMiraAccountProvider(value: unknown): value is MiraAccountProvider {
  return value === "google" || value === "openrouter";
}

export function miraAccountKeyringEnabled(): boolean {
  return process.env.MIRA_ACCOUNT_KEYRING_ENABLED === "true";
}

function requireKeyring() {
  if (!miraAccountKeyringEnabled()) {
    throw new Error("Die Kontospeicherung für KI-Schlüssel ist noch nicht verfügbar.");
  }
}

function keyringFailure(): Error {
  return new Error("Alos Schlüsselspeicher ist gerade nicht erreichbar. Bitte versuche es erneut.");
}

export async function listMiraAccountKeys(userId: string) {
  if (!miraAccountKeyringEnabled()) return { available: false, providers: [] };
  const { data, error } = await supabaseAdmin.rpc("mira_account_key_status", { p_account: userId });
  if (error) throw keyringFailure();
  return {
    available: true,
    providers: (data ?? [])
      .filter(({ provider }) => isMiraAccountProvider(provider))
      .map(({ provider, updated_at }) => ({ provider, updatedAt: updated_at })),
  };
}

export async function saveMiraAccountKey(
  userId: string,
  provider: MiraAccountProvider,
  key: string,
) {
  requireKeyring();
  const { error } = await supabaseAdmin.rpc("mira_account_key_save", {
    p_account: userId,
    p_provider: provider,
    p_value: key,
  });
  if (error) throw keyringFailure();
  return { saved: true };
}

export async function deleteMiraAccountKey(userId: string, provider: MiraAccountProvider) {
  requireKeyring();
  const { error } = await supabaseAdmin.rpc("mira_account_key_delete", {
    p_account: userId,
    p_provider: provider,
  });
  if (error) throw keyringFailure();
  return { saved: false };
}

/** Internal provider dispatch only. Never return this result in a user-facing server function. */
export async function readMiraAccountKeyForRequest(userId: string, provider: MiraAccountProvider) {
  requireKeyring();
  const { data, error } = await supabaseAdmin.rpc("mira_account_key_use", {
    p_account: userId,
    p_provider: provider,
  });
  if (error) throw keyringFailure();
  if (!data) throw new Error("Für diesen Anbieter ist kein Schlüssel im Konto gespeichert.");
  return data;
}
