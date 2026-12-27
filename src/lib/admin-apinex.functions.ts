import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Context, Cipher } from "./shared-apinex.server";

async function createProvider() {
  const { createSharedProvider } = await import("./shared-apinex.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  type Row = Cipher & { id: number; revision: number };
  type SharedDatabase = {
    public: {
      Tables: {
        alo_apinex_shared_key: { Row: Row; Insert: Row; Update: Partial<Row>; Relationships: [] };
      };
      Views: Record<never, never>;
      Functions: { reserve_alo_apinex_request: { Args: { p_revision: number }; Returns: boolean } };
      Enums: Record<never, never>;
      CompositeTypes: Record<never, never>;
    };
  };
  const sharedDb = supabaseAdmin as unknown as SupabaseClient<SharedDatabase>;
  const table = () => sharedDb.from("alo_apinex_shared_key");
  return createSharedProvider({
    enabled: process.env.ALO_SHARED_APINEX_ENABLED === "true",
    secret: process.env.ALO_SHARED_APINEX_ENCRYPTION_KEY,
    fetcher: fetch,
    async authorize(context) {
      if (context.claims.is_anonymous === true || context.claims.is_anonymous === "true")
        return false;
      const client = context.supabase as typeof supabaseAdmin;
      const { data, error } = await client.rpc(
        "has_global_role" as never,
        { p_role_name: "admin" } as never,
      );
      return !error && data === true;
    },
    async read() {
      const { data, error } = await table()
        .select("version,nonce,ciphertext,revision")
        .eq("id", 1)
        .maybeSingle();
      if (error) throw new Error("Cloud-Schlüssel nicht verfügbar.");
      return data as unknown as (Cipher & { revision: number }) | null;
    },
    async write(record, revision) {
      const newRow = { ...record, id: 1, revision: revision + 1 };
      const response =
        revision === 0
          ? await table().insert(newRow).select("revision")
          : await table().update(newRow).eq("id", 1).eq("revision", revision).select("revision");
      if (response.error)
        throw new Error("Speicherung fehlgeschlagen oder Schlüssel zwischenzeitlich geändert.");
      return Array.isArray(response.data) && response.data.length === 1;
    },
    async reserve(_userId, revision) {
      const { data, error } = await sharedDb.rpc("reserve_alo_apinex_request", {
        p_revision: revision,
      });
      return !error && data === true;
    },
  });
}
export const sharedApinexStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await createProvider()).status(context as unknown as Context));
export const saveSharedApinexKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => {
    const x = raw as Record<string, unknown> | null;
    if (
      !x ||
      typeof x.apiKey !== "string" ||
      x.apiKey.length > 210 ||
      typeof x.expectedRevision !== "number" ||
      !Number.isSafeInteger(x.expectedRevision) ||
      x.expectedRevision < 0
    )
      throw new Error("Ungültige Eingabe.");
    return { apiKey: x.apiKey, expectedRevision: x.expectedRevision };
  })
  .handler(async ({ context, data }) =>
    (await createProvider()).save(context as unknown as Context, data),
  );
export const sharedApinexChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => {
    const x = raw as Record<string, unknown> | null;
    if (!x || typeof x.text !== "string" || x.text.length > 4000)
      throw new Error("Ungültige Eingabe.");
    return { text: x.text };
  })
  .handler(async ({ context, data }) =>
    (await createProvider()).chat(context as unknown as Context, data),
  );
