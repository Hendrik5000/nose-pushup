import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

type Input = Record<string, unknown>;
const me = "00000000-0000-4000-8000-000000000001";
const group = "00000000-0000-4000-8021-0000000000aa";
const now = () => new Date().toISOString();

/** What friends want would lie on top of the page. */
async function fill(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  return tables;
}
/** Answers like the database part from docs/security/alo-2027 would after its release. */
async function release(page: Page, more: Record<string, (input: Input) => unknown> = {}) {
  const tables = await fill(page);
  tables.club_posts = ["00000000-0000-4000-8000-0000000000b2", me].map((user_id, index) => ({
    id: `00000000-0000-4000-8000-0000000000c${index}`,
    club_id: tables.clubs[0].id,
    user_id,
    kind: "text",
    body: index ? "Von mir" : "Von jemand anderem",
    created_at: now(),
  }));
  const calls: [string, Input][] = [];
  const list = {
    id: "l1",
    title: "Wocheneinkauf",
    owner: true,
    people: [{ id: me, name: "Alex", own: true }],
    items: [{ id: "i1", text: "Haferflocken", done: false }],
  };
  const answers: Record<string, (input: Input) => unknown> = {
    alo_2027_features: () => 1,
    social_overview: () => ({
      online: true,
      receipts: true,
      typing: true,
      blocked: [{ id: "b", name: "Störenfried" }],
      invitations: [
        {
          id: "v",
          club: "Eisenhart",
          name: "Mia",
          incoming: true,
          expiresAt: "2030-01-01T00:00:00Z",
        },
      ],
      activities: 2,
      lists: 1,
    }),
    my_sessions: () => [
      {
        id: "s1",
        device: "Mozilla/5.0 (Linux; Android 15) Chrome/140.0",
        created_at: now(),
        last_used: now(),
        current: true,
      },
      {
        id: "s2",
        device: "Mozilla/5.0 (Windows NT 10.0) Firefox/140.0",
        created_at: now(),
        last_used: now(),
        current: false,
      },
    ],
    end_session: () => true,
    my_groups: () => [
      {
        conversation_id: group,
        name: "Laufgruppe",
        role: "owner",
        members: 3,
        last_message_at: now(),
      },
    ],
    group_members: () => [
      { user_id: me, name: "Alex", role: "owner" },
      { user_id: "m2", name: "Mia", role: "moderator" },
      { user_id: "m3", name: "Emre", role: "member" },
    ],
    chat_presence_sync: () => [
      { user_id: "m2", name: "Mia", typing: true, online: true, read_at: "2030-01-01T00:00:00Z" },
    ],
    withdraw_message: () => true,
    report_content: () => null,
    coop_answer: () => null,
    activity_feed: () => [
      {
        workout_id: "w1",
        name: "Mia",
        own: false,
        audience: "friends",
        exercise_id: "pushup",
        count: 40,
        duration_ms: 60000,
        done_at: now(),
      },
    ],
    coop_list: () => [
      {
        id: "c1",
        title: "Tausend zusammen",
        exercise: "pushup",
        goal: 1000,
        endsAt: "2030-01-01T00:00:00Z",
        owner: false,
        joined: false,
        people: [{ name: "Mia", own: false, joined: true, count: 250 }],
      },
    ],
    micro_challenge_sync: ({ p_unit, p_target }) => ({
      unit: p_unit,
      target: p_target,
      done: 0,
      awarded: false,
    }),
    my_xp_history: () => [
      { id: 2, amount: 30, balance: 1030, reason: "on_workout_inserted", created_at: now() },
      { id: 1, amount: 1000, balance: 1000, reason: "opening", created_at: now() },
    ],
    my_shared_lists: () => [list],
    my_health_origins: () => [
      { day: "2026-12-20", origins: { steps: "health_connect", sleep_min: "watch" } },
    ],
    ...more,
  };
  await page.route("**/rest/v1/rpc/*", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    if (!answers[name] || route.request().method() !== "POST") return route.fallback();
    const input = (route.request().postDataJSON() ?? {}) as Input;
    calls.push([name, input]);
    return route.fulfill({
      json: answers[name](input),
      headers: { "access-control-allow-origin": "*" },
    });
  });
  return calls;
}
const called = (calls: [string, Input][], name: string) =>
  calls.filter(([one]) => one === name).map(([, input]) => input);

test("without the database part none of the new areas appears", async ({ member: page }) => {
  await fill(page);
  await open(page, "/settings/security");
  await expect(
    page.getByText("Eine Liste deiner angemeldeten Geräte gibt es noch nicht"),
  ).toBeVisible();
  await expect(page.getByText("Sichtbarkeit & Kontakte")).toHaveCount(0);
  await open(page, "/clubs");
  await expect(page.locator("button", { hasText: /^Melden$/ })).toHaveCount(0);
});

test("contacts, sharing and devices are managed in one place", async ({ member: page }) => {
  const calls = await release(page);
  await open(page, "/settings/security");
  await expect(page.getByText("Störenfried")).toBeVisible();
  await expect(page.getByText(/Eisenhart/)).toBeVisible();
  await expect(page.getByText("Firefox · Windows")).toBeVisible();
  await page
    .getByRole("button", { name: /^Abmelden/ })
    .first()
    .click();
  expect(called(calls, "end_session")).toEqual([]);
  await page.getByRole("button", { name: /^Ja/ }).click();
  await expect.poll(() => called(calls, "end_session")).toEqual([{ p_session: "s2" }]);
  expect(await problems(page)).toEqual([]);
});

test("a private group shows who writes, its roles and lets messages be withdrawn", async ({
  member: page,
}) => {
  const calls = await release(page);
  await open(page, "/chat");
  await expect(page.getByText("Laufgruppe").first()).toBeVisible();
  await page.getByText("Laufgruppe").first().click();
  await expect(page.getByText("Mia schreibt …")).toBeVisible();
  await page.getByText("Mia schreibt …").click();
  await expect(page.getByText("Emre · Mitglied")).toBeVisible();
  await expect(page.getByRole("button", { name: "Zum Moderator machen" })).toBeVisible();
  expect(await problems(page)).toEqual([]);
  expect(called(calls, "chat_presence_sync")[0]).toMatchObject({ p_conversation: group });
});

test("training shows shared activities and common goals; health names each origin", async ({
  member: page,
}) => {
  const calls = await release(page);
  await open(page, "/clubs");
  await page.getByText("Club-Feed").click();
  await expect(page.getByRole("button", { name: "Melden" })).toHaveCount(1);
  await open(page, "/health#health-sources");
  const origins = page.getByText("Herkunft der Werte");
  await origins.click();
  await expect(page.getByText("Schlaf: Uhr")).toBeVisible();
  await open(page, "/training");
  await page.getByText("Fortschritt und Widgets").filter({ visible: true }).click();
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  for (const widget of [/^Challenges/, /^Freunde/]) {
    await page.getByRole("button", { name: "+ Widget" }).click();
    await page.getByRole("button", { name: widget }).click();
  }
  await page.getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByRole("heading", { name: "Gemeinsame Challenges" })).toBeVisible();
  await expect(page.getByText(/Mia: Liegestütze, 40 Wiederholungen/)).toBeVisible();
  await page
    .getByRole("article", { name: "Tausend zusammen" })
    .getByRole("button", { name: "Mitmachen" })
    .click();
  await expect
    .poll(() => called(calls, "coop_answer"))
    .toEqual([{ p_challenge: "c1", p_join: true }]);
  expect(await problems(page)).toEqual([]);
});

test("messages can be withdrawn or reported and a file is sent as a file", async ({
  member: page,
}) => {
  const calls = await release(page, {
    chat_presence_sync: () => [
      { user_id: "m2", name: "Mia", typing: false, online: true, read_at: "2030-01-01T00:00:00Z" },
    ],
  });
  await open(page, "/chat");
  await page
    .getByRole("button", { name: /Mia Sommerfeld/ })
    .first()
    .click();
  const thread = page.getByLabel("Nachrichtenverlauf");
  await expect(thread.getByText("Gelesen")).toBeVisible();
  await expect(page.getByText("Online", { exact: true })).toBeVisible();

  page.on("dialog", (dialog) => void dialog.accept());
  await thread.getByText("Ja, die Linsensuppe war richtig gut").click({ button: "right" });
  await page.getByRole("button", { name: "Zurückziehen" }).click();
  await expect(thread.getByText("Nachricht zurückgezogen")).toBeVisible();
  await expect(thread.getByText("Ja, die Linsensuppe war richtig gut")).toHaveCount(0);
  expect(called(calls, "withdraw_message")).toHaveLength(1);

  await thread.getByText("Hast du die Rezepte schon probiert?").click({ button: "right" });
  await page.getByRole("button", { name: "Melden" }).click();
  await page
    .getByRole("button", { name: /absenden|senden/i })
    .last()
    .click();
  await expect(page.getByText("Danke. Die Meldung wird von Alo geprüft.")).toBeVisible();
  expect(called(calls, "report_content")[0]).toMatchObject({ p_kind: "message" });
  await page.getByRole("button", { name: "Schließen" }).click();

  await page.route("**/storage/v1/object/**", (route) =>
    /multipart/.test(route.request().headers()["content-type"] ?? "")
      ? route.fulfill({ json: { Key: "x" }, headers: { "access-control-allow-origin": "*" } })
      : route.fallback(),
  );
  await page.getByRole("button", { name: "Bild, Mira und Schnellantworten" }).click();
  await page.locator('input[accept*=".pdf"]').setInputFiles({
    name: "Trainingsplan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7 Test"),
  });
  await expect(thread.getByText("Trainingsplan.pdf")).toBeVisible();
});
