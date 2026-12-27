import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createSharedProvider,
  model,
  normalizeCatalog,
  seal,
  unseal,
  type Cipher,
  type Context,
} from "../src/lib/shared-apinex.server.ts";

const secret = "2b".repeat(32);
const key = "sk-apx-synthetic_fixture_123456";
const a: Context = { userId: "a", claims: { admin: true }, supabase: null };
const b: Context = { userId: "b", claims: { admin: true }, supabase: null };
const ordinary: Context = { userId: "u", claims: { admin: false }, supabase: null };
const row = {
  id: model,
  provider: "Free",
  allowFree: true,
  dollarsPer1M: 0,
  outputDollarsPer1M: 0,
  weight: 3,
  health: "live",
};

function fixture() {
  let db: (Cipher & { revision: number }) | null = null;
  let catalog: unknown = [row],
    allowed = true,
    quota = 1000000,
    reserved = true,
    responseModel: string = model;
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    assert.equal(init?.redirect, "manual");
    if (url.endsWith("/api/public/models")) {
      assert.equal(new Headers(init?.headers).get("authorization"), null);
      return Response.json({ models: catalog });
    }
    if (url.endsWith("/subscription")) return Response.json({ allowed, tokens_remaining: quota });
    if (url.endsWith("/chat/completions"))
      return Response.json({
        model: responseModel,
        choices: [{ message: { content: "Antwort von Mira" } }],
      });
    throw new Error("unexpected endpoint");
  };
  const impl = createSharedProvider({
    enabled: true,
    authorize: async (c) => c.claims.admin === true,
    secret,
    read: async () => db,
    write: async (rec, revision) => {
      if ((db?.revision ?? 0) !== revision) return false;
      db = { ...rec, revision: revision + 1 };
      return true;
    },
    reserve: async () => reserved,
    fetcher,
  });
  return {
    impl,
    calls,
    db: () => db,
    quota: (v: number) => (quota = v),
    allowed: (v: boolean) => (allowed = v),
    catalog: (v: unknown) => (catalog = v),
    reserved: (v: boolean) => (reserved = v),
    responseModel: (v: string) => (responseModel = v),
  };
}
test("encrypted key roundtrips with randomized nonce and rejects tampering", async () => {
  const x = await seal(key, secret),
    y = await seal(key, secret);
  assert.notEqual(x.nonce, y.nonce);
  assert.notEqual(x.ciphertext, y.ciphertext);
  assert(!JSON.stringify(x).includes(key));
  assert.equal(await unseal(x, secret), key);
  await assert.rejects(unseal({ ...x, ciphertext: y.ciphertext }, secret));
  await assert.rejects(unseal(x, "3c".repeat(32)));
});
test("admin A stores, admin B can send only explicit input, regular users denied", async () => {
  const t = fixture();
  await assert.rejects(t.impl.status(ordinary));
  await assert.rejects(t.impl.save(ordinary, { apiKey: key, expectedRevision: 0 }));
  await assert.rejects(t.impl.chat(ordinary, { text: "Hi" }));
  assert.equal(t.calls.length, 0);
  assert.deepEqual(await t.impl.save(a, { apiKey: key, expectedRevision: 0 }), {
    configured: true,
    revision: 1,
  });
  assert(!JSON.stringify(t.db()).includes(key));
  assert.deepEqual(await t.impl.status(b), { configured: true, revision: 1 });
  assert.deepEqual(await t.impl.chat(b, { text: "Hallo" }), { reply: "Antwort von Mira", model });
  const p = JSON.parse(String(t.calls.at(-1)?.init?.body));
  assert.deepEqual(Object.keys(p).sort(), ["max_tokens", "messages", "model", "stream"]);
  assert.deepEqual(p.messages, [{ role: "user", content: "Hallo" }]);
});
test("paid, ambiguous and exhausted choices cannot dispatch completions", async () => {
  const t = fixture();
  await t.impl.save(a, { apiKey: key, expectedRevision: 0 });
  for (const rows of [
    [{ ...row, dollarsPer1M: 0.01 }],
    [{ ...row, allowFree: false }],
    [{ ...row, weight: "3" }],
    [row, row],
    [{ ...row, outputDollarsPer1M: undefined }],
    {},
  ]) {
    t.catalog(rows);
    await assert.rejects(t.impl.chat(a, { text: "Hi" }));
  }
  t.catalog([row]);
  t.quota(0);
  await assert.rejects(t.impl.chat(a, { text: "Hi" }));
  t.quota(1000000);
  t.allowed(false);
  await assert.rejects(t.impl.chat(a, { text: "Hi" }));
  assert.equal(t.calls.filter((v) => v.url.endsWith("/chat/completions")).length, 0);
  assert.deepEqual(normalizeCatalog({ models: [row] }), { weight: 3 });
});
test("stale revision, invalid key, revoked admin and shared budget fail closed", async () => {
  const t = fixture();
  await t.impl.save(a, { apiKey: key, expectedRevision: 0 });
  await assert.rejects(t.impl.save(b, { apiKey: key, expectedRevision: 0 }));
  await assert.rejects(t.impl.save(b, { apiKey: "bad", expectedRevision: 1 }));
  await assert.rejects(t.impl.chat({ ...b, claims: { admin: false } }, { text: "Hi" }));
  t.reserved(false);
  await assert.rejects(t.impl.chat(b, { text: "Hi" }));
  assert.equal(t.calls.filter((v) => v.url.endsWith("/chat/completions")).length, 0);
});
test("an upstream substituted model is rejected; no retry or fallback", async () => {
  const t = fixture();
  await t.impl.save(a, { apiKey: key, expectedRevision: 0 });
  t.responseModel("paid-model");
  await assert.rejects(t.impl.chat(a, { text: "hello" }));
  assert.equal(t.calls.filter((v) => v.url.endsWith("/chat/completions")).length, 1);
});
test("isolated schema intended service-only and not an active migration", () => {
  const schema = readFileSync(
    new URL("../docs/security/shared-apinex-draft/schema.sql", import.meta.url),
    "utf8",
  );
  assert.match(
    schema,
    /revoke all on public\.alo_apinex_shared_key from public, anon, authenticated, service_role/i,
  );
  assert.match(schema, /alter table public\.alo_apinex_shared_key enable row level security/i);
  assert.match(schema, /security invoker set search_path=''/i);
  assert.match(
    schema,
    /grant execute on function public\.reserve_alo_apinex_request\(integer\) to service_role/i,
  );
});
