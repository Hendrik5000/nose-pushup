import assert from "node:assert/strict";
import { test } from "node:test";
import { canShowGuestSignIn } from "../src/lib/guest-auth-availability";

const backend = { url: "https://guest-test.invalid", key: "public-test" };
const config = (anonymous: boolean, disable = false) => ({
  external: { anonymous_users: anonymous },
  disable_signup: disable,
});

test("new Supabase guest entry requires BOTH auth settings and server guard", async () => {
  for (const [settings, ready, status, expected] of [
    [config(true), true, 200, true],
    [config(false), true, 200, false],
    [config(true, true), true, 200, false],
    [config(true), false, 200, false],
    [config(true), true, 404, false],
    [null, true, 200, false],
  ] as const) {
    const paths: string[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(input.toString());
      paths.push(url.pathname);
      assert.equal(url.origin, backend.url);
      assert.equal(new Headers(init?.headers).get("apikey"), backend.key);
      return url.pathname === "/auth/v1/settings"
        ? Response.json(settings)
        : Response.json(ready, { status });
    };
    assert.equal(await canShowGuestSignIn("supabase", backend, undefined, fetcher), expected);
    assert.deepEqual(paths.sort(), ["/auth/v1/settings", "/rest/v1/rpc/alo_guest_access_ready"]);
  }
});
test("legacy guest mode is unchanged, and unavailable or failing backends do not expose guest access", async () => {
  const fetcher: typeof fetch = async () => {
    throw Error("offline");
  };
  assert.equal(await canShowGuestSignIn("lovable", {}, undefined, fetcher), true);
  assert.equal(await canShowGuestSignIn("unavailable", backend, undefined, fetcher), false);
  assert.equal(await canShowGuestSignIn("supabase", backend, undefined, fetcher), false);
  assert.equal(
    await canShowGuestSignIn(
      "supabase",
      { ...backend, url: "http://example.test" },
      undefined,
      fetcher,
    ),
    false,
  );
});
