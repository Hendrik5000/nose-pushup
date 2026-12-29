import test from "node:test";
import assert from "node:assert/strict";
import { aloOAuthRedirect, resolveAloAuthConfig } from "../src/integrations/supabase/authBackend";

const target = "brbysefwzeokuelybkro";
const old = "dbnlybjlswuvxrccgqah";
const at = (projectId: string) => ({ projectId, url: `https://${projectId}.supabase.co` });

test("Lovable remains the default on the original project", () => {
  assert.deepEqual(resolveAloAuthConfig(at(old)), {
    mode: "lovable",
    providers: ["google", "apple"],
    flowType: "implicit",
  });
});

test("external authentication is opt-in and limited to the exact migration destination", () => {
  assert.equal(resolveAloAuthConfig(at(target)).mode, "unavailable");
  assert.equal(resolveAloAuthConfig({ ...at(old), url: at(target).url }).mode, "unavailable");
  assert.equal(resolveAloAuthConfig({ ...at(old), backend: "supabase" }).mode, "unavailable");
  assert.equal(
    resolveAloAuthConfig({ ...at(target), url: at(old).url, backend: "supabase" }).mode,
    "unavailable",
  );
  assert.deepEqual(resolveAloAuthConfig({ ...at(target), backend: "supabase" }), {
    mode: "supabase",
    providers: [],
    flowType: "pkce",
  });
  assert.deepEqual(
    resolveAloAuthConfig({
      ...at(target),
      backend: "supabase",
      providers: "google, google, other",
    }),
    { mode: "supabase", providers: ["google"], flowType: "pkce" },
  );
});

test("OAuth returns only to the same Alo origin and a safe internal page", () => {
  assert.equal(
    aloOAuthRedirect("https://alo-web.lovable.app", "/chat?q=hello"),
    "https://alo-web.lovable.app/auth?next=%2Fchat%3Fq%3Dhello",
  );
  assert.equal(
    aloOAuthRedirect("https://alo-web.lovable.app", "//other.example"),
    "https://alo-web.lovable.app/auth?next=%2F",
  );
});
