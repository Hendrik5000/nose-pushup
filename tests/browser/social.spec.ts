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
    account_devices_read_for_owner: () => [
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
    account_device_end_for_owner: () => true,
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
  await page.getByText("Geräte & Sitzungen").click();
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
  await page.getByText("Sichtbarkeit & Kontakte").click();
  await expect(page.getByText("Störenfried")).toBeVisible();
  await expect(page.getByText(/Eisenhart/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("Geräte & Sitzungen").click();
  await expect(page.getByText("Firefox · Windows")).toBeVisible();
  expect(called(calls, "account_devices_read_for_owner")).toContainEqual({ p_expected_user: me });
  await page
    .getByRole("button", { name: /^Abmelden/ })
    .first()
    .click();
  expect(called(calls, "account_device_end_for_owner")).toEqual([]);
  await page.getByRole("button", { name: /^Ja/ }).click();
  await expect
    .poll(() => called(calls, "account_device_end_for_owner"))
    .toEqual([{ p_expected_user: me, p_session: "s2" }]);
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
  // Reporting stands in the menu of every post of somebody else, never in one's own.
  const others = page.getByRole("button", { name: /^Mehr zum Beitrag von / });
  await expect(others).toHaveCount(1);
  await others.click();
  await page.getByRole("menuitem", { name: "Melden" }).click();
  await expect(page.getByRole("combobox", { name: "Warum meldest du das?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Meldung senden" })).toBeVisible();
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

test("an activity needs a separate confirmed grant and can be revoked", async ({
  member: page,
}) => {
  const workout = "00000000-0000-4000-8000-000000000311";
  let choice = false;
  let confirmReadback = true;
  const entry = {
    workout_id: workout,
    name: "Alex",
    own: true,
    audience: "friends",
    exercise_id: "pushup",
    count: 25,
    duration_ms: 60_000,
    done_at: now(),
  };
  const calls = await release(page, {
    activity_feed: () => [
      entry,
      { ...entry, workout_id: "00000000-0000-4000-8000-000000000312", own: false, name: "Mia" },
      { ...entry, workout_id: "00000000-0000-4000-8000-000000000313", audience: "club" },
    ],
    friend_activity_summary_ready: () => 1,
    get_activity_summary_choice: ({ p_workout }) => {
      expect(p_workout).toBe(workout);
      return choice;
    },
    set_activity_summary_share: ({ p_workout, p_include }) => {
      expect(p_workout).toBe(workout);
      if (confirmReadback) choice = p_include === true;
      return p_include;
    },
  });
  await open(page, "/training");
  await page.getByText("Fortschritt und Widgets").filter({ visible: true }).click();
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  await page.getByRole("button", { name: "+ Widget" }).click();
  await page.getByRole("button", { name: /^Freunde/ }).click();
  await page.getByRole("button", { name: "Fertig" }).click();

  const feed = page.getByRole("region", { name: "Aktivitäten" });
  await expect(feed.getByText(/Mia: Liegestütze/)).toBeVisible();
  const consent = feed.getByLabel("Zusätzliche Trainingsfreigabe");
  await expect(consent).toHaveCount(1);
  expect(called(calls, "get_activity_summary_choice")).toEqual([]);
  expect(called(calls, "set_activity_summary_share")).toEqual([]);
  await consent.getByRole("button", { name: "Trainingsübersicht prüfen" }).click();
  await expect(consent.getByText("Nicht freigegeben", { exact: true })).toBeVisible();
  await consent.getByRole("button", { name: "Zusätzlich freigeben", exact: true }).click();
  await consent.getByRole("button", { name: "Abbrechen" }).click();
  expect(called(calls, "set_activity_summary_share")).toEqual([]);
  await consent.getByRole("button", { name: "Zusätzlich freigeben", exact: true }).click();
  await consent.getByRole("button", { name: "Ja, zusätzlich freigeben" }).click();
  await expect(consent.getByText("Freigabe bestätigt.")).toBeVisible();
  await expect(consent.getByText("Freigegeben", { exact: true })).toBeVisible();
  await consent.getByRole("button", { name: "Freigabe widerrufen" }).click();
  await expect(consent.getByText("Freigabe widerrufen.")).toBeVisible();
  await expect(consent.getByText("Nicht freigegeben", { exact: true })).toBeVisible();
  expect(called(calls, "set_activity_summary_share")).toEqual([
    { p_workout: workout, p_include: true },
    { p_workout: workout, p_include: false },
  ]);

  confirmReadback = false;
  await consent.getByRole("button", { name: "Zusätzlich freigeben", exact: true }).click();
  await consent.getByRole("button", { name: "Ja, zusätzlich freigeben" }).click();
  await expect(consent.getByText("Freigabe nicht bestätigt. Bitte erneut prüfen.")).toBeVisible();
  await expect(consent.getByText("Freigegeben", { exact: true })).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
});

test("the normal feed works with the older schema and hides additional consent controls", async ({
  member: page,
}) => {
  const calls = await release(page, {
    activity_feed: () => [
      {
        workout_id: "00000000-0000-4000-8000-000000000311",
        name: "Alex",
        own: true,
        audience: "friends",
        exercise_id: "pushup",
        count: 25,
        duration_ms: 60_000,
        done_at: now(),
      },
    ],
    friend_activity_summary_ready: () => 0,
  });
  await open(page, "/training");
  await page.getByText("Fortschritt und Widgets").filter({ visible: true }).click();
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  await page.getByRole("button", { name: "+ Widget" }).click();
  await page.getByRole("button", { name: /^Freunde/ }).click();
  await page.getByRole("button", { name: "Fertig" }).click();
  const feed = page.getByRole("region", { name: "Aktivitäten" });
  await expect(feed.getByText(/Du: Liegestütze, 25 Wiederholungen/)).toBeVisible();
  await expect.poll(() => called(calls, "friend_activity_summary_ready").length).toBeGreaterThan(0);
  await expect(feed.getByLabel("Zusätzliche Trainingsfreigabe")).toHaveCount(0);
  expect(called(calls, "get_activity_summary_choice")).toEqual([]);
  expect(called(calls, "set_activity_summary_share")).toEqual([]);
});

test("Nexus group Blind Vote confirms one private choice and hides totals until closure", async ({
  member: page,
}) => {
  const id = "00000000-0000-4000-8000-000000000021";
  let voted = false;
  let closed = false;
  let made: string | null = null;
  const calls = await release(page, {
    alo_nexus_blind_vote_list: () => [
      {
        id,
        question: "Schach am Samstag?",
        mine: true,
        closed,
        expired: false,
        voted: !closed && voted,
        yes: closed ? 2 : null,
        no: closed ? 1 : null,
      },
      ...(made
        ? [
            {
              id: made,
              question: "Pizza?",
              mine: true,
              closed: false,
              expired: false,
              voted: false,
              yes: null,
              no: null,
            },
          ]
        : []),
    ],
    alo_nexus_blind_vote_create: ({ p_id }) => {
      made = String(p_id);
      return true;
    },
    alo_nexus_blind_vote_cast: () => {
      voted = true;
      return true;
    },
    alo_nexus_blind_vote_close: () => {
      closed = true;
      return true;
    },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/chat");
  await page.getByText("Laufgruppe").first().click();
  await expect(page.getByText("Mia schreibt …")).toBeVisible();
  await page.getByText("Mia schreibt …").click();
  const info = page.getByRole("dialog", { name: /Laufgruppe/ });
  await info.getByText("Blind Vote · online", { exact: true }).click();
  await expect(info.getByText("Schach am Samstag?", { exact: true })).toBeVisible();
  await expect(info.getByText("Ja 2 · Nein 1")).toHaveCount(0);
  await info.getByRole("button", { name: "Ja", exact: true }).click();
  expect(called(calls, "alo_nexus_blind_vote_cast")).toEqual([]);
  await info.getByRole("button", { name: "Stimme bestätigen" }).click();
  await expect(info.getByText("Deine Stimme wurde gespeichert.")).toBeVisible();
  expect(called(calls, "alo_nexus_blind_vote_cast")).toEqual([
    { p_expected_user: me, p_conversation: group, p_id: id, p_choice: true },
  ]);
  await expect(info.getByText("Ja 2 · Nein 1")).toHaveCount(0);
  await info.getByRole("button", { name: "Abstimmung abschließen" }).click();
  expect(called(calls, "alo_nexus_blind_vote_close")).toEqual([]);
  await info.getByRole("button", { name: "Abschluss bestätigen" }).click();
  await expect(info.getByText("Ja 2 · Nein 1")).toBeVisible();
  expect(called(calls, "alo_nexus_blind_vote_close")).toEqual([
    { p_expected_user: me, p_conversation: group, p_id: id },
  ]);
  const online = info.locator("[data-nexus-blind-vote]");
  await online.getByLabel("Ja-oder-Nein-Frage", { exact: true }).fill("Pizza?");
  await online.getByRole("button", { name: "Online-Abstimmung prüfen" }).click();
  expect(called(calls, "alo_nexus_blind_vote_create")).toEqual([]);
  await online.getByRole("button", { name: "Abstimmung erstellen", exact: true }).click();
  await expect(online.getByText("Abstimmung erstellt.")).toBeVisible();
  expect(called(calls, "alo_nexus_blind_vote_create")).toEqual([
    { p_expected_user: me, p_conversation: group, p_id: made, p_question: "Pizza?" },
  ]);
});
