import { expect, test } from "./fixtures";
import { open } from "./checks";

test("guest sign-in creates only a synthetic guest session and keeps online Nexus closed", async ({
  guest: page,
}) => {
  const id = "00000000-0000-4000-8000-000000000003";
  const user = {
    id,
    aud: "authenticated",
    role: "authenticated",
    is_anonymous: true,
    app_metadata: {},
    user_metadata: { display_name: "Gast" },
    created_at: "2026-01-01T00:00:00Z",
  };
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const session = {
    access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({
      sub: id,
      exp: expires,
      role: "authenticated",
      is_anonymous: true,
    })}.signature`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expires,
    refresh_token: "synthetic-guest-refresh",
    user,
  };
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  let created = 0;
  await page.route("**/auth/v1/signup", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const body = route.request().postDataJSON();
    expect(body.data?.display_name).toBe("Gast");
    expect(body.email).toBeUndefined();
    expect(body.password).toBeUndefined();
    created++;
    return route.fulfill({ json: session, headers });
  });
  await page.route("**/auth/v1/user", async (route) => route.fulfill({ json: user, headers }));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/auth?next=%2Ftraining");
  await page.getByRole("button", { name: "Als Gast fortfahren" }).click();
  await expect(page).toHaveURL(/\/training$/);
  expect(created).toBe(1);
  // A URL change alone does not mean the post-signup document has finished its auth gate.
  // Wait for the actual signed-in layout and the generated guest, not a second fake session.
  await expect(page.getByRole("navigation", { name: "Alo-Dock" })).toBeVisible();
  await expect(page.locator(".studio-pending")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate((expectedId) => {
        try {
          const raw = localStorage.getItem("sb-alo-browser-test-auth-token");
          const saved = JSON.parse(raw ?? "null");
          return saved?.user?.id === expectedId && saved?.user?.is_anonymous === true;
        } catch {
          return false;
        }
      }, id),
    )
    .toBe(true);

  // Deliberately test a fresh direct Nexus URL, not a client-side navigation or a retry loop
  // that can interrupt the new document and hide which auth assertion failed.
  await page.goto("/chat", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.locator("h1").first()).toBeAttached();
  await expect(page.locator(".studio-pending")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Nexus mit deinem Konto" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Konto sichern" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Nachricht/ })).toHaveCount(0);
  expect(created).toBe(1);
});
