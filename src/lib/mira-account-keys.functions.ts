import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeProviderApiKey } from "@/lib/ai-provider-errors";
import { assertMiraAccountIdentity, expectedMiraAccount } from "@/lib/mira-account-identity";
import { isGeminiModelMode } from "@/lib/gemini-models";

function validateProvider(value: unknown): "google" | "openrouter" {
  if (value !== "google" && value !== "openrouter") {
    throw new Error("Dieser Anbieter kann nicht im Alo-Konto gespeichert werden.");
  }
  return value;
}

export const getMiraAccountKeyStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ({
    expectedUserId: expectedMiraAccount(
      (input as { expectedUserId?: unknown } | null)?.expectedUserId,
    ),
  }))
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { listMiraAccountKeys } = await import("@/lib/mira-account-keys.server");
    return listMiraAccountKeys(context.userId, sessionId);
  });

export const saveMyMiraAccountKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as { provider?: unknown; key?: unknown; expectedUserId?: unknown };
    const key = normalizeProviderApiKey(data.key);
    if (!key) throw new Error("Bitte gib einen API-Schlüssel ein.");
    return {
      provider: validateProvider(data.provider),
      key,
      expectedUserId: expectedMiraAccount(data.expectedUserId),
    };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { saveMiraAccountKey } = await import("@/lib/mira-account-keys.server");
    return saveMiraAccountKey(context.userId, sessionId, data.provider, data.key);
  });

export const deleteMyMiraAccountKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as { provider?: unknown; expectedUserId?: unknown };
    return {
      provider: validateProvider(data.provider),
      expectedUserId: expectedMiraAccount(data.expectedUserId),
    };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { deleteMiraAccountKey } = await import("@/lib/mira-account-keys.server");
    return deleteMiraAccountKey(context.userId, sessionId, data.provider);
  });

export const setMyMiraAccountKeyEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as {
      provider?: unknown;
      enabled?: unknown;
      expectedUserId?: unknown;
    };
    if (typeof data.enabled !== "boolean")
      throw new Error("Aktivierung muss ausdrücklich gewählt werden.");
    return {
      provider: validateProvider(data.provider),
      enabled: data.enabled,
      expectedUserId: expectedMiraAccount(data.expectedUserId),
    };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { setMiraAccountKeyEnabled } = await import("@/lib/mira-account-keys.server");
    return setMiraAccountKeyEnabled(context.userId, sessionId, data.provider, data.enabled);
  });

/** Explicitly requested, authenticated GET of Google model metadata, never generation. */
export const checkMyGeminiAccountAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as { expectedUserId?: unknown; model?: unknown };
    if (typeof data.model !== "string" || !isGeminiModelMode(data.model))
      throw new Error("Gemini-Modell nicht freigegeben.");
    return { expectedUserId: expectedMiraAccount(data.expectedUserId), model: data.model };
  })
  .handler(async ({ context, data }) => {
    const sessionId = assertMiraAccountIdentity(
      data.expectedUserId,
      context.userId,
      context.claims,
    );
    const { readMiraAccountKeyForRequest } = await import("@/lib/mira-account-keys.server");
    const { inspectGeminiModelAccess } = await import("@/lib/gemini-access.server");
    const key = await readMiraAccountKeyForRequest(context.userId, sessionId, "google");
    return inspectGeminiModelAccess(key, data.model);
  });
