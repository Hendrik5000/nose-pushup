import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeProviderApiKey } from "@/lib/ai-provider-errors";

function validateProvider(value: unknown): "google" | "openrouter" {
  if (value !== "google" && value !== "openrouter") {
    throw new Error("Dieser Anbieter kann nicht im Alo-Konto gespeichert werden.");
  }
  return value;
}

function expectedAccount(input: unknown): string {
  if (typeof input !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input)) {
    throw new Error("Dein Alo-Konto konnte nicht bestätigt werden.");
  }
  return input;
}

function assertSameAccount(expected: string, authenticated: string) {
  if (expected !== authenticated)
    throw new Error("Das Alo-Konto hat sich geändert. Bitte versuche es erneut.");
}

export const getMiraAccountKeyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listMiraAccountKeys } = await import("@/lib/mira-account-keys.server");
    return listMiraAccountKeys(context.userId);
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
      expectedUserId: expectedAccount(data.expectedUserId),
    };
  })
  .handler(async ({ context, data }) => {
    assertSameAccount(data.expectedUserId, context.userId);
    const { saveMiraAccountKey } = await import("@/lib/mira-account-keys.server");
    return saveMiraAccountKey(context.userId, data.provider, data.key);
  });

export const deleteMyMiraAccountKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as { provider?: unknown; expectedUserId?: unknown };
    return {
      provider: validateProvider(data.provider),
      expectedUserId: expectedAccount(data.expectedUserId),
    };
  })
  .handler(async ({ context, data }) => {
    assertSameAccount(data.expectedUserId, context.userId);
    const { deleteMiraAccountKey } = await import("@/lib/mira-account-keys.server");
    return deleteMiraAccountKey(context.userId, data.provider);
  });
