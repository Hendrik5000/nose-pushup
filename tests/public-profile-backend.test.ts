import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { publicProfileSlug, resolvePublicProfileBackend } from "../src/lib/public-profile-backend";
import { resolveAloPublicBackend } from "../src/integrations/supabase/publicBackendConfig";

const config = {
  backend: "supabase",
  url: "https://abcdefghijklmno.supabase.co",
  projectId: "abcdefghijklmno",
  key: "sb_publishable_test",
};

test("public profile uses the selected project, never a secret key or mixed project", () => {
  assert.deepEqual(resolvePublicProfileBackend(config), { url: config.url, key: config.key });
  assert.equal(resolvePublicProfileBackend({ ...config, projectId: "otherbackendref" }), null);
  assert.equal(resolvePublicProfileBackend({ ...config, key: "sb_secret_test" }), null);
  assert.equal(resolvePublicProfileBackend({ ...config, key: "" }), null);
  const jwt = (role: string) =>
    `e30.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.test`;
  assert.equal(resolvePublicProfileBackend({ ...config, key: jwt("service_role") }), null);
  assert.equal(resolvePublicProfileBackend({ ...config, key: jwt("authenticated") }), null);
  assert.equal(resolvePublicProfileBackend({ ...config, key: jwt("anon") })?.key, jwt("anon"));
  const selected = resolveAloPublicBackend(
    {
      backend: "lovable",
      url: "https://oldbackend.supabase.co",
      projectId: "oldbackend",
      key: "sb_publishable_old",
    },
    true,
  );
  assert.equal(resolvePublicProfileBackend(selected)?.url, selected.url);
  assert.notEqual(resolvePublicProfileBackend(selected)?.url, "https://oldbackend.supabase.co");
  assert.doesNotMatch(
    readFileSync("src/lib/public-profile.functions.ts", "utf8"),
    /process\.env\["SUPABASE_(URL|PUBLISHABLE_KEY)"\]/,
  );
});

test("only the exact existing browser fixture may use the synthetic non-key", () => {
  const fixture = {
    backend: "lovable",
    projectId: "alo-browser-test",
    url: "https://alo-browser-test.invalid",
    key: "browser-test-key",
  };
  assert.deepEqual(resolvePublicProfileBackend(fixture), { url: fixture.url, key: fixture.key });
  assert.equal(resolvePublicProfileBackend({ ...fixture, url: "https://other.invalid" }), null);
});

test("invalid addresses never truncate into a different public profile", () => {
  assert.equal(publicProfileSlug("  Visible  "), "Visible");
  assert.equal(publicProfileSlug(""), "");
  assert.equal(publicProfileSlug("x".repeat(61)), "");
  assert.equal(publicProfileSlug({ slug: "visible" }), "");
  assert.equal(publicProfileSlug("x".repeat(60)), "x".repeat(60));
});
