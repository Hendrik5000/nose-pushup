export type Context = { userId: string; claims: Record<string, unknown>; supabase: unknown };
export type Cipher = { version: 1; nonce: string; ciphertext: string };
type SharedRow = Cipher & { revision: number };
type Deps = {
  authorize: (context: Context) => Promise<boolean>;
  read: () => Promise<SharedRow | null>;
  write: (record: Cipher, revision: number) => Promise<boolean>;
  reserve: (userId: string, revision: number) => Promise<boolean>;
  secret?: string;
  enabled: boolean;
  fetcher: typeof fetch;
};
function jsonObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
const apiOrigin = "https://api.apinex.bond/v1";
const catalogUrl = "https://apinex.bond/api/public/models";
export const model = "free/deepseek-v4.1-flash";
const error = (msg = "APInex ist momentan nicht verfügbar.") => new Error(msg);
const AAD = new TextEncoder().encode("alo:shared-apinex:v1");
const encode = (v: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...(v instanceof Uint8Array ? v : new Uint8Array(v))));
const decode = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
function validateKey(value: unknown) {
  if (typeof value !== "string" || !/^sk-apx-[A-Za-z0-9_-]{12,200}$/.test(value))
    throw error("Ungültiges APInex-Schlüsselformat.");
  return value;
}
async function cipherKey(secret: unknown) {
  if (typeof secret !== "string" || !/^[0-9a-f]{64}$/i.test(secret))
    throw error("Cloud-Verschlüsselung ist nicht eingerichtet.");
  const bytes = Uint8Array.from(secret.match(/../g)!, (v) => parseInt(v, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(value: unknown, secret: unknown): Promise<Cipher> {
  const key = await cipherKey(secret);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: AAD },
    key,
    new TextEncoder().encode(validateKey(value)),
  );
  return { version: 1, nonce: encode(nonce), ciphertext: encode(ct) };
}
export async function unseal(record: Cipher, secret: unknown) {
  try {
    if (record.version !== 1) throw error();
    const nonce = decode(record.nonce),
      ct = decode(record.ciphertext);
    if (nonce.length !== 12 || ct.length < 17 || ct.length > 300) throw error();
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce, additionalData: AAD },
      await cipherKey(secret),
      ct,
    );
    return validateKey(new TextDecoder("utf-8", { fatal: true }).decode(plain));
  } catch {
    throw error("Cloud-Schlüssel kann nicht gelesen werden.");
  }
}
export function normalizeCatalog(raw: unknown) {
  // Strict adapter: unrecognized shape is rejected until the real provider contract is verified.
  const list = jsonObject(raw)?.models;
  if (!Array.isArray(list)) return null;
  const rows = list.map((item: unknown) => jsonObject(item)).filter((x) => x?.id === model);
  if (rows.length !== 1) return null;
  const x = rows[0];
  return x &&
    x.allowFree === true &&
    x.provider === "Free" &&
    x.dollarsPer1M === 0 &&
    x.outputDollarsPer1M === 0 &&
    typeof x.weight === "number" &&
    Number.isSafeInteger(x.weight) &&
    x.weight >= 1 &&
    x.weight <= 10 &&
    x.health === "live"
    ? { weight: x.weight }
    : null;
}
async function json(fetcher: typeof fetch, url: string, init: RequestInit): Promise<unknown> {
  let res;
  try {
    res = await fetcher(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(15000) });
  } catch {
    throw error();
  }
  if (!res.ok || res.redirected || (res.status >= 300 && res.status < 400))
    throw error(
      res.status === 429 ? "Kontingent oder Anfragelimit erreicht." : "APInex-Anfrage abgelehnt.",
    );
  try {
    return await res.json();
  } catch {
    throw error();
  }
}
async function checkFree(fetcher: typeof fetch, key: string, minimum: number) {
  const [catalog, quota] = await Promise.all([
    json(fetcher, catalogUrl, { method: "GET", headers: { accept: "application/json" } }),
    json(fetcher, apiOrigin + "/subscription", {
      method: "GET",
      headers: { authorization: "Bearer " + key, accept: "application/json" },
    }),
  ]);
  const entry = normalizeCatalog(catalog);
  const account = jsonObject(quota);
  if (
    !entry ||
    account?.allowed !== true ||
    typeof account.tokens_remaining !== "number" ||
    !Number.isSafeInteger(account.tokens_remaining) ||
    account.tokens_remaining < minimum * entry.weight
  )
    throw error("Gratis-Kontingent oder Modell nicht sicher bestätigt. Es wird nichts gesendet.");
}
export function createSharedProvider({
  authorize,
  read,
  write,
  reserve,
  secret,
  fetcher,
  enabled,
}: Deps) {
  async function admin(context: Context) {
    if (enabled !== true || !(await authorize(context)))
      throw error("APInex ist nur für berechtigte Admins verfügbar.");
    await cipherKey(secret);
  }
  return {
    async status(context: Context) {
      await admin(context);
      const record = await read();
      return { configured: Boolean(record), revision: record?.revision ?? 0 };
    },
    async save(
      context: Context,
      { apiKey, expectedRevision }: { apiKey: string; expectedRevision: number },
    ) {
      await admin(context);
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw error();
      const key = validateKey(apiKey);
      // A save performs only read-only eligibility checks. No completion or paid fallback.
      await checkFree(fetcher, key, 1);
      const record = await seal(key, secret);
      await admin(context);
      if (!(await write(record, expectedRevision)))
        throw error("Der gemeinsame Schlüssel wurde inzwischen geändert. Bitte neu laden.");
      return { configured: true, revision: expectedRevision + 1 };
    },
    async chat(context: Context, { text }: { text: string }) {
      await admin(context);
      if (typeof text !== "string" || !text.trim() || text.length > 4000)
        throw error("Bitte 1 bis 4000 Zeichen eingeben.");
      const record = await read();
      if (!record) throw error("Noch kein gemeinsamer Schlüssel hinterlegt.");
      const key = await unseal(record, secret);
      // No automatic context, attachments, tools, images, retries or fallback.
      await admin(context);
      if (!(await reserve(context.userId, record.revision)))
        throw error("Anfragelimit erreicht oder gemeinsamer Schlüssel geändert.");
      await checkFree(fetcher, key, 20000);
      await admin(context);
      const reply = await json(fetcher, apiOrigin + "/chat/completions", {
        method: "POST",
        headers: { authorization: "Bearer " + key, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          max_tokens: 600,
          messages: [{ role: "user", content: text.trim() }],
        }),
      });
      const outer = jsonObject(reply);
      if (outer?.model !== model)
        throw error("APInex hat nicht das freigegebene Modell bestätigt.");
      const first = Array.isArray(outer.choices) ? jsonObject(outer.choices[0]) : null;
      const answer = jsonObject(first?.message)?.content;
      if (typeof answer !== "string" || !answer.trim() || answer.length > 30000) throw error();
      // Reject exact key if an upstream service ever echoes it.
      if (answer.includes(key)) throw error();
      return { reply: answer, model };
    },
  };
}
