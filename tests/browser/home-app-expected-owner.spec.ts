import { open } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("home app-name sync submits only the expected account and preserves its acknowledged revision", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter((item) => item.kind !== "battle_invitation");
  // Keep this settings/sync scenario isolated from the filled-account battle invitation modal.
  await page.route("**/rest/v1/rpc/get_my_pending_battle_invitations", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    await route.fulfill({ json: [], headers });
  });
  const owner = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  const scopes = ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"];
  await page.addInitScript(
    ({ owner, other, scopes }) => {
      if (localStorage.getItem("home-owner-guard-fixture")) return;
      localStorage.setItem("home-owner-guard-fixture", "1");
      for (const scope of scopes) {
        for (const [id, name] of [
          [owner, "Mein Mira"],
          [other, "Fremde Mira"],
        ]) {
          localStorage.setItem(
            `alo-home-app-hub-settings-v1:v2:${scope}:${id}`,
            JSON.stringify({
              schemaVersion: 4,
              order: [],
              nameOverrides: { mira: name },
              background: { kind: "none" },
              favorites: [],
              collapsedGroups: [],
              tileSizes: {},
              widgetOrder: [],
              widgetSizes: {},
            }),
          );
        }
      }
    },
    { owner, other, scopes },
  );
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  const writes: unknown[] = [];
  let records: Record<string, unknown>[] = [];
  let reads = 0;
  await page.route("**/rest/v1/home_app_sync_records?**", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    expect(new URL(route.request().url()).searchParams.get("user_id")).toBe(`eq.${owner}`);
    reads += 1;
    await route.fulfill({ json: records, headers: cors });
  });
  await page.route("**/rest/v1/marketplace_apps?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("select") !== "id" || params.get("created_by") !== `eq.${owner}`)
      return route.fallback();
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    await route.fulfill({ json: [], headers: cors });
  });
  await page.route("**/rest/v1/rpc/write_home_app_sync_record_for_owner", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const request = route.request().postDataJSON();
    writes.push(request);
    records = [
      {
        kind: "home_name",
        app_key: "mira",
        name: "Mein Mira",
        version: null,
        enabled: null,
        deleted: false,
        revision: 1,
      },
    ];
    await route.fulfill({ json: records, headers: cors });
  });
  await open(page, "/");
  await expect(page).toHaveURL(/\/ai$/);
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toEqual({
    p_expected_user: owner,
    p_kind: "home_name",
    p_app_key: "mira",
    p_name: "Mein Mira",
    p_version: null,
    p_enabled: null,
    p_deleted: false,
    p_expected_revision: 0,
  });
  await expect
    .poll(() =>
      page.evaluate(
        ({ owner }) =>
          Object.keys(localStorage)
            .filter(
              (key) => key.startsWith("alo-home-app-account-sync-v1:v2:") && key.endsWith(owner),
            )
            .some((key) =>
              JSON.parse(localStorage.getItem(key)!).records.some(
                (row: { revision: number }) => row.revision === 1,
              ),
            ),
        { owner },
      ),
    )
    .toBe(true);
  const readsBeforeReload = reads;
  await page.reload();
  await expect.poll(() => reads).toBeGreaterThan(readsBeforeReload);
  await expect
    .poll(() =>
      page.evaluate(
        ({ other }) =>
          Object.keys(localStorage)
            .filter(
              (key) => key.startsWith("alo-home-app-hub-settings-v1:v2:") && key.endsWith(other),
            )
            .map((key) => JSON.parse(localStorage.getItem(key)!).nameOverrides.mira),
        { other },
      ),
    )
    .toEqual(["Fremde Mira", "Fremde Mira"]);
  expect(writes).toHaveLength(1);
});
