const providerMemory = new Map<string, unknown>();
type VaultProvider = { provider: "google" | "openrouter"; updatedAt: string; enabled: boolean };
export type ProviderVaultSnapshot = {
  available: boolean;
  unavailableReason?: "not-enabled" | "server-not-configured" | "unreachable";
  providers: VaultProvider[];
  shared: { available: boolean; remaining: number; limit: number };
};
const vaultMemory = new Map<string, ProviderVaultSnapshot>();
const listeners = new Set<() => void>();
let revision = 0;
const notify = () => {
  revision++;
  for (const listener of listeners) listener();
};
export const subscribeProviderMemory = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getProviderMemoryRevision = () => revision;

function providerMemoryKey(userId?: string | null): string {
  return userId ? `user:${userId}` : "anonymous";
}

/** Return a defensive copy so UI edits cannot mutate the shared in-tab value. */
export function getProviderMemory<T>(userId?: string | null): T | null {
  const value = providerMemory.get(providerMemoryKey(userId));
  return value === undefined ? null : structuredClone(value as T);
}

export function setProviderMemory<T>(userId: string | null | undefined, value: T): void {
  providerMemory.set(providerMemoryKey(userId), structuredClone(value));
  notify();
}

/** Only metadata about a verified account is kept here, never a cloud secret. */
export function getProviderVaultStatus(userId?: string | null): ProviderVaultSnapshot | null {
  const value = userId ? vaultMemory.get(providerMemoryKey(userId)) : undefined;
  return value ? structuredClone(value) : null;
}
export function setProviderVaultStatus(userId: string, value: ProviderVaultSnapshot): void {
  vaultMemory.set(providerMemoryKey(userId), structuredClone(value));
  notify();
}

/** Clear all API-key state on logout/account switch, or one explicitly named account. */
export function clearProviderMemory(userId?: string | null): void {
  if (userId === undefined) {
    providerMemory.clear();
    vaultMemory.clear();
    notify();
    return;
  }
  providerMemory.delete(providerMemoryKey(userId));
  vaultMemory.delete(providerMemoryKey(userId));
  notify();
}
