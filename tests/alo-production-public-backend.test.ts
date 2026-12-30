import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolveAloPublicBackend } from "../src/integrations/supabase/publicBackendConfig";
import { resolveAloAuthConfig } from "../src/integrations/supabase/authBackend";
import { resolveSupabaseBackendScope } from "../src/integrations/supabase/backendScope";

test("host-injected legacy Supabase settings cannot override the reviewed production release", () => {
  const legacy = {
    backend: "supabase",
    providers: "apple",
    projectId: "dbnlybjlswuvxrccgqah",
    url: "https://dbnlybjlswuvxrccgqah.supabase.co",
    key: "legacy-host-key",
  };
  assert.equal(resolveAloAuthConfig(legacy).mode, "unavailable");
  const release = resolveAloPublicBackend(legacy, true);
  assert.equal(release.projectId, "brbysefwzeokuelybkro");
  assert.equal(release.url, "https://brbysefwzeokuelybkro.supabase.co");
  assert.equal(
    createHash("sha256").update(release.key!).digest("hex"),
    "6244966b0f34b31582cd338f720c840d3ea2f985e61b84dd6c832ae49eb960de",
  );
  assert.deepEqual(resolveAloAuthConfig(release), {
    mode: "supabase",
    providers: ["google"],
    flowType: "pkce",
  });
  assert.equal(resolveSupabaseBackendScope(release), "supabase:brbysefwzeokuelybkro");
});

test("production selects the same release even when provider or backend variables are missing", () => {
  const release = resolveAloPublicBackend({}, true);
  assert.deepEqual(resolveAloAuthConfig(release).providers, ["google"]);
  assert.equal(release.backend, "supabase");
});

test("isolated browser fixture stays isolated even in a production build", () => {
  const fixture = {
    backend: "lovable",
    projectId: "alo-browser-test",
    url: "https://alo-browser-test.invalid",
    key: "browser-test-key",
  };
  assert.deepEqual(resolveAloPublicBackend(fixture, true), fixture);
  assert.deepEqual(resolveAloPublicBackend(fixture, false), fixture);
  assert.equal(
    resolveAloPublicBackend({ ...fixture, key: "wrong" }, true).projectId,
    "brbysefwzeokuelybkro",
  );
});

test("development and local fixture configuration remain explicit", () => {
  const config = {
    backend: "lovable",
    projectId: "dbnlybjlswuvxrccgqah",
    url: "https://dbnlybjlswuvxrccgqah.supabase.co",
    key: "legacy-local",
  };
  assert.deepEqual(resolveAloPublicBackend(config, false), config);
});
