import type { SupabaseClient } from "@supabase/supabase-js";

/** Native /native/mira is intentionally fixed; Web preferences do not change this route. */
export const NATIVE_MIRA_PROVIDER = "google";
export const NATIVE_MIRA_MODEL = "gemini-3.1-flash-lite";
export type WebMiraModel =
  "auto" | "gemini-4-hydrogen" | "gemini-3.1-flash-lite" | "openrouter/free";
const WEB_LABELS: Record<WebMiraModel, string> = {
  auto: "Automatisch (Web)",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "gemini-3.1-flash-lite": "Gemini 3.1 Flash-Lite",
  "openrouter/free": "OpenRouter Free",
};

export type NativeMiraAccountScope = {
  owner: string;
  epoch: number;
  current(): boolean;
};
type Identity = { id: string; is_anonymous?: boolean } | null;
export type NativeMiraPreferenceGateway = {
  session(): Promise<Identity>;
  verifiedUser(): Promise<Identity>;
  preference(owner: string): Promise<unknown>;
};
type Scoped = { owner: string; epoch: number };
export type NativeMiraWebPreference = Scoped &
  ({ status: "confirmed"; model: WebMiraModel } | { status: "not-set" | "unavailable" });
export type NativeMiraReceipt = Scoped & {
  provider: typeof NATIVE_MIRA_PROVIDER;
  model: typeof NATIVE_MIRA_MODEL;
  replyStyle?: "account" | "default" | "unavailable";
};

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function live(scope: NativeMiraAccountScope | null | undefined): scope is NativeMiraAccountScope {
  try {
    return Boolean(
      scope &&
      typeof scope.owner === "string" &&
      UUID.test(scope.owner) &&
      Number.isSafeInteger(scope.epoch) &&
      scope.epoch >= 0 &&
      scope.current(),
    );
  } catch {
    return false;
  }
}
function member(identity: Identity, owner: string) {
  // Unknown guest status is not a verified non-guest account.
  return identity?.id === owner && identity.is_anonymous === false;
}
function scoped(value: Scoped | null | undefined, scope: Scoped) {
  return value?.owner === scope.owner && value.epoch === scope.epoch;
}
function webModel(value: unknown): value is WebMiraModel {
  return typeof value === "string" && Object.hasOwn(WEB_LABELS, value);
}

/** Optional read-only gateway. No credential, provider, other preference or write access. */
export function createNativeMiraPreferenceGateway(
  db: SupabaseClient | null | undefined,
): NativeMiraPreferenceGateway | null {
  if (
    !db ||
    typeof db.auth?.getSession !== "function" ||
    typeof db.auth?.getUser !== "function" ||
    typeof db.from !== "function"
  )
    return null;
  return {
    async session() {
      const { data, error } = await db.auth.getSession();
      if (error) return null;
      const user = data.session?.user;
      return user ? { id: user.id, is_anonymous: user.is_anonymous } : null;
    },
    async verifiedUser() {
      const { data, error } = await db.auth.getUser();
      if (error) return null;
      const user = data.user;
      return user ? { id: user.id, is_anonymous: user.is_anonymous } : null;
    },
    async preference(owner) {
      const { data, error } = await db
        .from("alo_account_preferences")
        .select("user_id,key,value")
        .eq("user_id", owner)
        .eq("key", "mira-model")
        .limit(2);
      if (error) throw Error("Web-Auswahl nicht verfügbar");
      return data;
    },
  };
}

/** Run only on an explicit read request. Verify the signed-in user before the
 * preference query (which also uses existing database RLS), and discard results
 * from old account epochs. No local or cloud writes, no default model guessing.
 */
export async function readNativeMiraWebPreference(
  scope: NativeMiraAccountScope | null | undefined,
  gateway: NativeMiraPreferenceGateway | null | undefined,
): Promise<NativeMiraWebPreference | null> {
  if (!live(scope)) return null;
  const captured: Scoped = { owner: scope.owner, epoch: scope.epoch };
  const valid = () => live(scope) && scoped(captured, scope);
  const unavailable = (): NativeMiraWebPreference | null =>
    valid() ? { ...captured, status: "unavailable" } : null;
  if (!gateway) return unavailable();
  try {
    if (!member(await gateway.session(), captured.owner) || !valid()) return unavailable();
    if (!member(await gateway.verifiedUser(), captured.owner) || !valid()) return unavailable();
    const rows = await gateway.preference(captured.owner);
    if (!valid()) return null;
    if (!member(await gateway.session(), captured.owner) || !valid()) return unavailable();
    if (!Array.isArray(rows) || rows.length > 1) return unavailable();
    if (!rows.length) return { ...captured, status: "not-set" };
    const row: unknown = rows[0];
    if (
      !record(row) ||
      row.user_id !== captured.owner ||
      row.key !== "mira-model" ||
      !webModel(row.value)
    )
      return unavailable();
    return { ...captured, status: "confirmed", model: row.value };
  } catch {
    return unavailable();
  }
}

/** Only an actual successful native transport response can confirm this model.
 * Supply the captured request owner/epoch and the unmodified response JSON here
 * before extracting reply. Missing/other provider/model is never called confirmed.
 * No reply text, token, key or other metadata is retained in the receipt.
 */
export function confirmNativeMiraResponse(
  scope: NativeMiraAccountScope | null | undefined,
  response: unknown,
): NativeMiraReceipt | null {
  if (
    !live(scope) ||
    !record(response) ||
    response.provider !== NATIVE_MIRA_PROVIDER ||
    response.model !== NATIVE_MIRA_MODEL ||
    typeof response.reply !== "string" ||
    !response.reply.trim()
  )
    return null;
  return {
    owner: scope.owner,
    epoch: scope.epoch,
    provider: NATIVE_MIRA_PROVIDER,
    model: NATIVE_MIRA_MODEL,
    ...(response.replyStyle === "account" ||
    response.replyStyle === "default" ||
    response.replyStyle === "unavailable"
      ? { replyStyle: response.replyStyle }
      : {}),
  };
}

export function nativeMiraModelNotice(
  scope: NativeMiraAccountScope | null | undefined,
  web: NativeMiraWebPreference | null | undefined,
  receipt: NativeMiraReceipt | null | undefined,
) {
  if (!live(scope)) return null;
  const confirmed =
    scoped(receipt, scope) &&
    receipt?.provider === NATIVE_MIRA_PROVIDER &&
    receipt.model === NATIVE_MIRA_MODEL;
  const selected =
    scoped(web, scope) && web?.status === "confirmed" && webModel(web.model) ? web.model : null;
  const webStatus = selected
    ? WEB_LABELS[selected]
    : scoped(web, scope) && web?.status === "not-set"
      ? "Keine Web-Auswahl gespeichert"
      : "Web-Auswahl nicht bestätigt";
  return {
    native: "Android: Gemini 3.1 Flash-Lite",
    actual: confirmed
      ? "Letzte Antwort: Gemini 3.1 Flash-Lite · Server bestätigt"
      : "Antwortmodell noch nicht bestätigt",
    web: webStatus,
    relation:
      selected === NATIVE_MIRA_MODEL
        ? "Die Web-Auswahl entspricht dem festen Android-Modell. Android wechselt nicht automatisch."
        : "Die Web-Auswahl wird in Android noch nicht übernommen. Android nutzt derzeit nur das feste Modell.",
    access:
      "Ein eigener Google-Gemini-API-Schlüssel ist erforderlich. Tarif und Restkontingent sind nicht bestätigt.",
  };
}
