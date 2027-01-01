import { normalizeProviderApiKey } from "./ai-provider-errors";
import { expectedMiraAccount } from "./mira-account-identity";

export const MIRA_CATALOG_PROVIDERS = ["google", "openrouter", "anthropic", "openai"] as const;
export type MiraCatalogProvider = (typeof MIRA_CATALOG_PROVIDERS)[number];
export type MiraCatalogModel = {
  id: string;
  name: string;
  capabilities: string[];
  price: "free-reported" | "priced" | "unknown";
};
export type MiraCatalogResult =
  | { status: "ok"; models: MiraCatalogModel[]; truncated: boolean }
  | { status: "unauthorized" | "rate-limited" | "unavailable" };

export type MiraCatalogRequest = {
  provider: MiraCatalogProvider;
  expectedUserId: string;
  credential: { source: "account" } | { source: "tab" | "once"; key: string };
};

export function readMiraCatalogRequest(input: unknown): MiraCatalogRequest {
  if (!input || typeof input !== "object") throw new Error("Ungültige Modellabfrage.");
  const data = input as Record<string, unknown>;
  if (Object.keys(data).some((key) => !["provider", "expectedUserId", "credential"].includes(key)))
    throw new Error("Ungültige Modellabfrage.");
  if (!MIRA_CATALOG_PROVIDERS.includes(data.provider as MiraCatalogProvider))
    throw new Error("Anbieter für Modellkatalog nicht verfügbar.");
  const provider = data.provider as MiraCatalogProvider;
  const expectedUserId = expectedMiraAccount(data.expectedUserId);
  if (!data.credential || typeof data.credential !== "object")
    throw new Error("Eigener API-Schlüssel erforderlich.");
  const credential = data.credential as Record<string, unknown>;
  const existing = provider === "google" || provider === "openrouter";
  if (existing && credential.source === "account" && Object.keys(credential).length === 1)
    return { provider, expectedUserId, credential: { source: "account" } };
  if (
    Object.keys(credential).length === 2 &&
    Object.keys(credential).every((key) => ["source", "key"].includes(key)) &&
    ((existing && credential.source === "tab") || (!existing && credential.source === "once"))
  ) {
    const key = normalizeProviderApiKey(credential.key);
    if (key)
      return {
        provider,
        expectedUserId,
        credential: { source: credential.source as "tab" | "once", key },
      };
  }
  throw new Error("Eigener API-Schlüssel erforderlich.");
}
