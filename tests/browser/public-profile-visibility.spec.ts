import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("a private-profile switch revokes sharing even with an invalid unsaved address", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter((item) => item.kind !== "battle_invitation");
  // The full synthetic account normally has a pending battle invite and opens a modal.
  // This settings-only scenario does not test invitations.
  await page.route("**/rest/v1/rpc/get_my_pending_battle_invitations", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    await route.fulfill({ json: [], headers });
  });
  const own = tables.profiles.find(
    (profile) => profile.id === "00000000-0000-4000-8000-000000000001",
  );
  if (!own) throw Error("missing synthetic own profile");
  own.public_slug = "saved-profile";
  own.public_enabled = true;
  let received: unknown;
  await page.route("**/rest/v1/rpc/alo_save_public_profile_visibility", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "*",
        },
      });
      return;
    }
    received = route.request().postDataJSON();
    own.public_enabled = false;
    await route.fulfill({
      json: [{ public_slug: "saved-profile", public_enabled: false }],
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    });
  });
  await open(page, "/settings/community");
  await page.getByText("Öffentliches Profil", { exact: true }).click();
  const toggle = page.getByRole("switch", { name: "Öffentliches Profil umschalten" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.getByRole("textbox", { name: "Profil-Adresse" }).fill("!");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Profil ist privat", { exact: true })).toBeVisible();
  expect(received).toEqual({ p_expected_user: own.id, p_slug: null, p_enabled: false });
  await expect(page.getByRole("button", { name: "Profil teilen" })).toBeDisabled();
});
