import { expect, test as base, type Page } from "@playwright/test";

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "browser-test@example.test",
  app_metadata: {},
  user_metadata: { display_name: "Alex" },
  created_at: "2026-01-01T00:00:00Z",
  is_anonymous: false,
};

function fakeSession() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  // Two days: a test may set the clock to another hour of the day and must stay signed in.
  const lasts = 172_800;
  const expiresAt = Math.floor(Date.now() / 1000) + lasts;
  const token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: user.id, exp: expiresAt, role: "authenticated" }),
    "signature",
  ].join(".");
  return {
    access_token: token,
    refresh_token: "refresh",
    expires_at: expiresAt,
    expires_in: lasts,
    token_type: "bearer",
    user,
  };
}

/** Only the local app is reachable; the backend answers with an empty account. */
async function isolate(page: Page) {
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "127.0.0.1") {
      return request.method() === "GET" ? route.continue() : route.abort();
    }
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (url.pathname.startsWith("/auth/v1/user")) return route.fulfill({ json: user, headers });
    if (url.pathname.startsWith("/rest/v1/")) {
      const single = (request.headers().accept ?? "").includes("vnd.pgrst.object");
      const json = single ? { id: user.id, display_name: "Alex", onboarded: true } : [];
      return route.fulfill({ json, headers });
    }
    return route.abort();
  });
}

/** Elsewhere the film and the introductions were seen already; they have tests of their own. */
async function knowsAlo(page: Page) {
  await page.addInitScript((id) => {
    localStorage.setItem("alo-film-seen-v1", "1");
    // One test counts by the address of the made-up project instead of without a project.
    const scopes = ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"];
    for (const scope of scopes)
      for (const owner of [id, "besuch"])
        localStorage.setItem(`alo-intros-v1:v2:${scope}:${owner}`, '{"seen":[],"off":true}');
  }, user.id);
}

export const test = base.extend<{ newcomer: boolean; guest: Page; member: Page }>({
  /** Someone who opens Alo for the very first time on this device. */
  newcomer: [false, { option: true }],
  guest: async ({ page, newcomer }, provide) => {
    await isolate(page);
    if (!newcomer) await knowsAlo(page);
    await provide(page);
  },
  member: async ({ page, newcomer }, provide) => {
    await isolate(page);
    if (!newcomer) await knowsAlo(page);
    await page.addInitScript(
      ({ session, id }) => {
        localStorage.setItem("sb-alo-browser-test-auth-token", JSON.stringify(session));
        localStorage.setItem(`nose-push:tour-seen:v2:${id}`, "1");
      },
      { session: fakeSession(), id: user.id },
    );
    await provide(page);
  },
});

export { expect };
