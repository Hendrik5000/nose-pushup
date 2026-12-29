import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const me = "00000000-0000-4000-8000-000000000001";
const unavailable = "00000000-0000-4000-8000-999999999999";
type Input = { p_days?: number; p_friend?: string | null };

async function prepare(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const friend = String(tables.profiles.find((one) => one.display_name === "Emre")!.id);
  const chat = "00000000-0000-4000-8000-0000000000d1";
  const day = new Date().toLocaleDateString("sv");
  tables.daily_stats = [
    { user_id: friend, day, sessions: 70, total_reps: 700 },
    { user_id: me, day, sessions: 9, total_reps: 999 },
  ];
  let unknown = false;
  const reads: Input[] = [];
  const headers = { "access-control-allow-origin": "*" };
  await page.route("**/rest/v1/rpc/get_my_dms", (route) =>
    route.fulfill({
      json: [{ conversation_id: chat, other_id: friend, other_name: "Emre", is_friend: true }],
      headers,
    }),
  );
  await page.route("**/rest/v1/rpc/friend_activity_summary_ready", (route) =>
    route.fulfill({ json: 1, headers }),
  );
  await page.route("**/rest/v1/rpc/friend_activity_summary", (route) => {
    const input = (route.request().postDataJSON() ?? {}) as Input;
    reads.push(input);
    return route.fulfill({
      json: unknown
        ? [{ user_id: unavailable, sessions: 800 }]
        : input.p_friend === friend
          ? input.p_days === 1
            ? []
            : [{ user_id: friend, sessions: 2 }]
          : input.p_friend === null
            ? [
                { user_id: friend, sessions: 2 },
                { user_id: me, sessions: 1 },
              ]
            : [],
      headers,
    });
  });
  return {
    friend,
    reads,
    invalid: () => {
      unknown = true;
    },
  };
}

test("a friend's actual shared count is opened deliberately and cleared on collapse", async ({
  member: page,
}) => {
  const setup = await prepare(page);
  await open(page, "/settings/community");
  const row = page.locator(".social-contact").filter({
    has: page.getByText("Emre", { exact: true }),
  });
  await expect(row.getByText("Freundesprofil")).toBeVisible();
  expect(setup.reads).toEqual([]);
  await row.getByText("Freundesprofil").click();
  const panel = row.getByLabel("Freigegebene Trainingseinheiten");
  await expect(panel).toBeVisible();
  expect(setup.reads).toEqual([]);
  await panel.getByRole("button", { name: "Freigegebene Einheiten ansehen" }).click();
  await expect(panel.getByText("2 freigegebene Einheiten")).toBeVisible();
  expect(setup.reads).toEqual([{ p_days: 7, p_friend: setup.friend }]);
  await expect(panel.getByText(/700|999|70 freigegebene/)).toHaveCount(0);
  await panel.getByLabel("Zeitraum").selectOption("1");
  await expect(panel.getByText("2 freigegebene Einheiten")).toHaveCount(0);
  await panel.getByRole("button", { name: "Freigegebene Einheiten ansehen" }).click();
  await expect(
    panel.getByText("Keine freigegebenen Einheiten in diesem Zeitraum verfügbar."),
  ).toBeVisible();
  await row.getByText("Freundesprofil").click();
  await expect(panel).toHaveCount(0);
  await row.getByText("Freundesprofil").click();
  await expect(panel).toBeVisible();
  await expect(
    panel.getByText(/Keine freigegebenen Einheiten in diesem Zeitraum verfügbar/),
  ).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
});

test("friend comparison never displays unconfirmed identities or loads automatically", async ({
  member: page,
}) => {
  const setup = await prepare(page);
  await open(page, "/leaderboard");
  await page.getByRole("button", { name: "Freunde", exact: true }).click();
  await page.getByRole("button", { name: "Training nach Zeitraum" }).click();
  const own = page.getByRole("region", { name: "Eigenes Training nach Zeitraum" });
  await expect(own.getByText("999", { exact: true })).toBeVisible();
  await own.getByText("Freigegebene Trainingseinheiten vergleichen", { exact: true }).click();
  expect(setup.reads).toEqual([]);
  const comparison = own
    .locator("details")
    .filter({ hasText: "Freigegebene Trainingseinheiten vergleichen" });
  await comparison.getByRole("button", { name: "Vergleich laden" }).click();
  await expect(comparison.getByText("Emre", { exact: true })).toBeVisible();
  await expect(comparison.getByText("Du", { exact: true })).toBeVisible();
  expect(setup.reads).toEqual([{ p_days: 7, p_friend: null }]);
  await expect(comparison.getByText(/700|999|70/)).toHaveCount(0);
  setup.invalid();
  await comparison.getByRole("button", { name: "Vergleich laden" }).click();
  await expect(comparison.getByText("Freigaben nicht vollständig bestätigt.")).toBeVisible();
  await expect(comparison.getByText("Emre", { exact: true })).toHaveCount(0);
  await expect(comparison.getByText("800", { exact: true })).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
});
