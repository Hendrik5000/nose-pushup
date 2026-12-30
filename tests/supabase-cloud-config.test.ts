import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const env = read(".env");
const config = read("supabase/config.toml");
const serverClient = read("src/integrations/supabase/client.server.ts");

function envValue(name: string): string {
  const line = env.split(/\r?\n/).find((entry) => entry.startsWith(`${name}=`));
  assert.ok(line, `Missing ${name} in tracked .env`);
  return line.slice(name.length + 1).replace(/^['"]|['"]$/g, "");
}

test("browser and server public settings resolve to verified independent Alo Supabase", () => {
  const projectId = "brbysefwzeokuelybkro";
  const expectedUrl = `https://${projectId}.supabase.co`;
  assert.equal(envValue("SUPABASE_URL"), expectedUrl);
  assert.equal(envValue("VITE_SUPABASE_URL"), expectedUrl);
  assert.equal(envValue("SUPABASE_PROJECT_ID"), projectId);
  assert.equal(envValue("VITE_SUPABASE_PROJECT_ID"), projectId);
  assert.equal(envValue("VITE_ALO_AUTH_BACKEND"), "supabase");
  assert.equal(envValue("VITE_ALO_OAUTH_PROVIDERS"), "google");

  // Opaque publishable keys have no project-ref JWT claim. Pin the fingerprint of
  // the enabled target public key verified in Supabase; rotation must be reviewed.
  const key = envValue("SUPABASE_PUBLISHABLE_KEY");
  const browserKey = envValue("VITE_SUPABASE_PUBLISHABLE_KEY");
  assert.ok(key === browserKey, "Browser and server must use the same public key");
  assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key), "Use only a modern publishable key");
  assert.equal(
    createHash("sha256").update(key).digest("hex"),
    "6244966b0f34b31582cd338f720c840d3ea2f985e61b84dd6c832ae49eb960de",
    "The public key must belong to the independently verified project",
  );
  assert.ok(!/sb_secret_|SERVICE_ROLE_KEY\s*=/i.test(env), "No server secret in tracked .env");
  assert.ok(
    !/^(?:VITE_)?(?:MIRA_ACCOUNT_KEYRING_ENABLED|ALO_SHARED_OPENROUTER_ENABLED)\s*=/m.test(env),
    "Runtime activation flags must remain server-only",
  );
});

test("Supabase CLI is bound to the independent project and migrations/seeds stay disabled", () => {
  assert.match(config, /^project_id\s*=\s*"brbysefwzeokuelybkro"/m);
  assert.match(config, /\[db\.migrations\][\s\S]*?enabled\s*=\s*false/);
  assert.match(config, /\[db\.seed\][\s\S]*?enabled\s*=\s*false/);
});

test("browser fixtures remain isolated from the independent live project", () => {
  const playwright = read("playwright.config.ts");
  assert.match(playwright, /VITE_ALO_AUTH_BACKEND:\s*"lovable"/);
  assert.match(playwright, /VITE_SUPABASE_URL:\s*"https:\/\/alo-browser-test\.invalid"/);
  assert.match(playwright, /SUPABASE_PROJECT_ID:\s*"alo-browser-test"/);
  assert.ok(
    !playwright.includes("brbysefwzeokuelybkro"),
    "Browser fixtures must not target live data",
  );
});

test("server admin client selects the managed legacy or separate external server-only key", () => {
  assert.match(serverClient, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(serverClient, /ALO_(?:REBUILD|SUPABASE)_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(serverClient, /process\.env\.SUPABASE_SERVICE_ROLE_KEY\s*\|\|/);
  assert.match(serverClient, /process\.env\.ALO_EXTERNAL_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(serverClient, /resolveAloAdminBackend/);
  assert.doesNotMatch(serverClient, /VITE_[A-Z_]*SERVICE_ROLE_KEY/);
});
