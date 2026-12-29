import assert from "node:assert/strict";
import test from "node:test";
import { resolveAloAdminBackend } from "../src/integrations/supabase/adminBackend.server";

const legacyRef = "dbnlybjlswuvxrccgqah";
const externalRef = "brbysefwzeokuelybkro";
const origin = (ref: string) => `https://${ref}.supabase.co`;
// Synthetic nonfunctional credential strings: project configuration, not cryptographic proof.
const jwt = (ref: string, role = "service_role") =>
  `header.${Buffer.from(JSON.stringify({ ref, role })).toString("base64url")}.fixture`;
const legacyKey = jwt(legacyRef);
const externalKey = "sb_secret_synthetic_new_key";
const external = {
  backend: "supabase",
  url: origin(externalRef),
  projectId: externalRef,
  legacyKey,
  externalKey,
};

test("legacy uses only the old managed credential", () => {
  assert.deepEqual(resolveAloAdminBackend({ url: origin(legacyRef), legacyKey, externalKey }), {
    url: origin(legacyRef),
    key: legacyKey,
    mode: "lovable",
  });
  assert.equal(resolveAloAdminBackend({ url: origin(legacyRef), externalKey }), null);
});

test("explicit external mode never falls back to the legacy credential", () => {
  assert.deepEqual(resolveAloAdminBackend(external), {
    url: origin(externalRef),
    key: externalKey,
    mode: "supabase",
  });
  assert.equal(resolveAloAdminBackend({ ...external, externalKey: undefined }), null);
  assert.equal(resolveAloAdminBackend({ ...external, externalKey: legacyKey }), null);
  assert.equal(resolveAloAdminBackend({ ...external, externalKey: jwt(legacyRef) }), null);
  assert.ok(resolveAloAdminBackend({ ...external, externalKey: jwt(externalRef) }));
});

test("mixed project and browser credentials are rejected without network requests", () => {
  assert.equal(resolveAloAdminBackend({ ...external, backend: undefined }), null);
  assert.equal(resolveAloAdminBackend({ ...external, projectId: legacyRef }), null);
  assert.equal(resolveAloAdminBackend({ ...external, url: origin(legacyRef) }), null);
  assert.equal(resolveAloAdminBackend({ ...external, url: origin(externalRef) + "/auth" }), null);
  assert.equal(resolveAloAdminBackend({ ...external, url: "https://attacker.example" }), null);
  assert.equal(resolveAloAdminBackend({ ...external, externalKey: "sb_publishable_fake" }), null);
  assert.equal(
    resolveAloAdminBackend({ ...external, externalKey: jwt(externalRef, "anon") }),
    null,
  );
});
