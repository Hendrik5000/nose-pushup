import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import type {
  PaidQuoteDependencies,
  PaidQuoteRecord,
  PaidQuoteStore,
  ReviewedPaidTariff,
} from "./mira-paid-quote.server";

/** Deliberately empty until official tariff, hard output/input ceilings and dispatch semantics
 * have been reviewed at the same time. Displaying model metadata does NOT validate a tariff.
 * No frontend request can add a row or supply a tariff, and stale rows are rejected by the core.
 */
const REVIEWED_TARIFFS: readonly ReviewedPaidTariff[] = Object.freeze([]);

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (
    supabaseAdmin.rpc as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: unknown }>
  )(name, args);
  if (error) throw new Error("Kostenfreigabe konnte nicht bestätigt werden.");
  return data;
}

function envelope(record: PaidQuoteRecord) {
  return {
    p_account: record.scope.accountId,
    p_session: record.scope.sessionId,
    p_provider: record.provider,
    p_model: record.model,
    p_envelope: record.envelopeDigest,
    p_tariff_revision: record.tariffRevision,
    p_maximum_micros: record.maximumUsdMicros,
    p_output_tokens: record.maxOutputTokens,
  };
}

const store: PaidQuoteStore = {
  async issue(record) {
    const response = await rpc("mira_paid_quote_issue", envelope(record));
    const row =
      Array.isArray(response) && response.length === 1
        ? (response[0] as Record<string, unknown>)
        : null;
    if (!row || typeof row.quote_id !== "string" || typeof row.expires_at !== "string")
      throw new Error("Kostenfreigabe konnte nicht bestätigt werden.");
    return { id: row.quote_id, expiresAt: Date.parse(row.expires_at) };
  },
  async consume(id, record) {
    return (await rpc("mira_paid_quote_consume", { p_quote_id: id, ...envelope(record) })) === true;
  },
};

/** Not wired to a public endpoint. A future dispatch must supply the reviewed account opt-in
 * reader, owned encrypted credential store and explicit UI; the adapter rejects every quote
 * even if someone prematurely sets the feature flag.
 */
export function disabledPaidMiraQuoteDependencies(): PaidQuoteDependencies {
  return {
    enabled:
      ALO_PUBLIC_BACKEND.backend === "supabase" && process.env.MIRA_PAID_BYOK_ENABLED === "true",
    optedIn: async () => false,
    tariffs: REVIEWED_TARIFFS,
    digestKey: process.env.MIRA_PAID_QUOTE_DIGEST_KEY ?? "",
    store,
    now: Date.now,
  };
}
