import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { after, before } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { DRAFT, localAloDatabase, applyAlo2027PostDraft } from "./alo-2027-schema";

const [ada, ben, cem, dia] = [1, 2, 3, 4].map(
  (n) => `00000000-0000-4000-8000-00000000000${n}` as const,
);
let db: PGlite;
let untouched: unknown;

/** Runs as one signed-in person, with the rights of the browser. */
async function as<T = Record<string, unknown>>(
  user: string,
  sql: string,
  params: unknown[] = [],
  claims: Record<string, unknown> = {},
): Promise<T[]> {
  await db.exec(`reset role; set app.subject = '${user}';
    set app.claims = '${JSON.stringify({ sub: user, is_anonymous: false, ...claims })}'; set role authenticated`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const one = async <T>(user: string, call: string, params: unknown[] = [], claims = {}) =>
  (await as<{ v: T }>(user, `select public.${call} as v`, params, claims))[0]?.v;
const denied = (work: Promise<unknown>) => assert.rejects(work, { code: "42501" });
const own = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
const befriend = async (a: string, b: string) => {
  await db.exec(`insert into friendships(requester_id, addressee_id) values ('${a}','${b}');
    update friendships set status = 'accepted' where requester_id = '${a}' and addressee_id = '${b}'`);
};
const workout = async (user: string, count: number, exercise = "pushup", ms = 1000) =>
  String(
    (
      await as<{ id: string }>(
        user,
        "insert into workouts(user_id, exercise_id, count, duration_ms) values ($1,$2,$3,$4) returning id",
        [user, exercise, count, ms],
      )
    )[0].id,
  );

before(async () => {
  db = await localAloDatabase();
  for (const [id, name] of [
    [ada, "Ada"],
    [ben, "Ben"],
    [cem, "Cem"],
    [dia, "Dia"],
  ])
    await db.exec(`insert into auth.users(id, email) values ('${id}', '${name}@example.test');
      insert into profiles(id, display_name) values ('${id}', '${name}')
        on conflict (id) do update set display_name = excluded.display_name`);
  await workout(ada, 30);
  await workout(ben, 12);
  await db.exec(
    `insert into global_role_assignments(user_id, role_name, granted_by) values ('${dia}','admin','${dia}')`,
  );
  const state = async () => ({
    profiles: await own("select id, xp, level, personal_bests from profiles order by id"),
    workouts: await own("select id, count, duration_ms from workouts order by id"),
    // What Hendrik compares by hand before and after (docs/security/alo-2027/README.md).
    verify: (await db.exec(readFileSync("docs/security/alo-2027/verify.sql", "utf8")))[1].rows,
  });
  untouched = await state();
  await db.exec(readFileSync(DRAFT, "utf8"));
  assert.deepEqual(await state(), untouched, "Der Entwurf ändert vorhandene Leistungen nicht.");
  await applyAlo2027PostDraft(db);
  assert.deepEqual(
    await state(),
    untouched,
    "Nachgelagerte Migrationen ändern keine vorhandenen Leistungen.",
  );
  await befriend(ada, ben);
});
after(() => db.close());

test("no new table can be read or written directly, and nobody signed out can call anything", async () => {
  const tables = [
    "user_blocks",
    "social_settings",
    "chat_presence",
    "club_invitations",
    "activity_shares",
    "content_reports",
    "coop_challenges",
    "coop_members",
    "xp_ledger",
    "micro_challenge_days",
    "app_ratings",
    "shared_lists",
    "shared_list_members",
    "shared_list_items",
    "game_saves",
  ];
  for (const table of tables) {
    await denied(as(ada, `select * from public.${table}`));
    await denied(as(ada, `delete from public.${table}`));
  }
  const open =
    await own(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
    and has_function_privilege('anon', p.oid, 'execute') and p.proname in ('alo_2027_features','my_sessions',
    'end_session','set_block','withdraw_message','social_overview','micro_challenge_sync','my_xp_history',
    'alo_nexus_secret_drop_create','alo_nexus_secret_drop_list','alo_nexus_secret_drop_remove')`);
  assert.deepEqual(open, []);
  await denied(as(ada, "select * from alo_nexus_drop_private.drops"));
  await denied(as(ada, `select public.alo_name('${ben}')`));
  await denied(one(ada, "my_groups()", [], {}).then(() => one("", "set_block($1, true)", [ben])));
});

test("Secret Drops respect real Nexus membership and server release, without sending a regular message", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  const id = "00000000-0000-4000-8000-000000000123";
  const opens = new Date(Date.now() + 3600000).toISOString();
  const before = await own("select count(*) as count from public.messages");
  assert.equal(
    await one<boolean>(ada, "alo_nexus_secret_drop_create($1,$2,$3,$4,$5)", [
      ada,
      dm,
      id,
      opens,
      "Private test drop",
    ]),
    true,
  );
  const list = (user: string) =>
    one<{ body: string | null; released: boolean }[]>(user, "alo_nexus_secret_drop_list($1,$2)", [
      user,
      dm,
    ]);
  assert.equal((await list(ada))[0].body, null);
  assert.equal((await list(ben))[0].body, null);
  await denied(list(cem));
  await db.query(
    "update alo_nexus_drop_private.drops set created_at=now()-interval '2 hours',opens_at=now()-interval '1 hour' where id=$1",
    [id],
  );
  assert.equal((await list(ben))[0].body, "Private test drop");
  assert.equal((await list(ben))[0].released, true);
  assert.equal(
    await one<boolean>(ben, "alo_nexus_secret_drop_remove($1,$2,$3)", [ben, dm, id]),
    false,
  );
  assert.equal(
    await one<boolean>(ada, "alo_nexus_secret_drop_remove($1,$2,$3)", [ada, dm, id]),
    true,
  );
  assert.deepEqual(await list(ben), []);
  assert.deepEqual(await own("select count(*) as count from public.messages"), before);
});

test("XP history names amount, balance and reason; the stored total stays the start", async () => {
  const [first] = await as<{ reason: string; balance: number }>(
    ada,
    "select * from my_xp_history()",
  );
  assert.equal(first.reason, "opening");
  const before = first.balance;
  await workout(ada, 5);
  const rows = await as<{ reason: string; amount: number; balance: number }>(
    ada,
    "select * from my_xp_history()",
  );
  assert.ok(rows.some((row) => row.reason === "on_workout_inserted" && row.amount > 0));
  const [{ xp }] = await own(`select xp from profiles where id = '${ada}'`);
  assert.equal(rows[0].balance, xp);
  assert.equal(before + rows.slice(0, -1).reduce((sum, row) => sum + row.amount, 0), xp);
  assert.ok((await as(ben, "select * from my_xp_history()")).length < rows.length);
});

test("self-reported micro challenge completion cannot award additional XP", async () => {
  type State = { done: number; target: number; awarded: boolean };
  const xp = async () => Number((await own(`select xp from profiles where id = '${ben}'`))[0].xp);
  const start = await one<State>(ben, "micro_challenge_sync('reps', 20)");
  assert.deepEqual([start.done, start.awarded], [12, false]);
  // A smaller goal later in the day changes nothing.
  assert.equal((await one<State>(ben, "micro_challenge_sync('reps', 5)")).target, 20);
  await workout(ben, 10);
  const before = await xp();
  const completed = await one<State & { verified: boolean; bonus_available: boolean }>(
    ben,
    "micro_challenge_sync('reps', 20)",
  );
  assert.equal(completed.done, 22);
  assert.equal(completed.awarded, false);
  assert.equal(completed.verified, false);
  assert.equal(completed.bonus_available, false);
  assert.equal(await xp(), before);
  await one(ben, "micro_challenge_sync('reps', 20)");
  assert.equal(await xp(), before);
  assert.ok(
    !(await as<{ reason: string }>(ben, "select * from my_xp_history()")).some(
      (r) => r.reason === "micro_challenge_sync",
    ),
  );
});

test("activities stay private until shared, and can be taken back", async () => {
  const id = await workout(ada, 22);
  const seen = async (user: string) =>
    (await as<{ workout_id: string }>(user, "select * from activity_feed()")).map(
      (r) => r.workout_id,
    );
  assert.deepEqual(await seen(ben), []);
  await denied(one(ben, "share_activity($1, 'friends')", [id]));
  await one(ada, "share_activity($1, 'friends')", [id]);
  assert.deepEqual(await seen(ben), [id]);
  assert.deepEqual(await seen(cem), []);
  await one(ada, "share_activity($1, 'club')", [id]);
  assert.deepEqual(await seen(ben), []);
  await one(ada, "share_activity($1, 'private')", [id]);
  assert.deepEqual(await seen(ada), []);
});

test("typing, read and online show only when both sides agree, and end by themselves", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  type Peer = { typing: boolean; online: boolean; read_at: string | null };
  const sync = (user: string, typing = false) =>
    as<Peer>(user, "select * from chat_presence_sync($1, $2, now())", [dm, typing]);
  await sync(ada, true);
  assert.deepEqual(await own("select * from chat_presence"), []);
  await one(ada, "set_social_settings(true, true, true)");
  await sync(ada, true);
  const [hidden] = await sync(ben);
  assert.deepEqual([hidden.typing, hidden.online, hidden.read_at], [false, false, null]);
  await one(ben, "set_social_settings(true, true, true)");
  const [shown] = await sync(ben);
  assert.deepEqual([shown.typing, shown.online, !!shown.read_at], [true, true, true]);
  await db.exec(
    "update chat_presence set typing_until = now() - interval '1 second', online_until = now()",
  );
  const [ended] = await sync(ben);
  assert.deepEqual([ended.typing, ended.online], [false, false]);
  await one(ada, "set_social_settings(false, false, false)");
  assert.deepEqual(
    await own(
      `select read_at, typing_until, online_until from chat_presence where user_id = '${ada}'`,
    ),
    [{ read_at: null, typing_until: null, online_until: null }],
  );
  await denied(sync(cem));
});

test("withdrawing removes the text for everyone and cannot be undone or faked", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  const [{ id }] = await as<{ id: string }>(
    ada,
    "insert into messages(conversation_id, user_id, content) values ($1,$2,'geheim') returning id",
    [dm, ada],
  );
  await denied(one(ben, "withdraw_message($1)", [id]));
  await denied(as(ada, "update messages set withdrawn_at = now() where id = $1", [id]));
  assert.equal(await one(ada, "withdraw_message($1)", [id]), true);
  const [row] = await as<{ content: string; withdrawn_at: unknown }>(
    ben,
    "select content, withdrawn_at from messages where id = $1",
    [id],
  );
  assert.equal(row.content, "");
  assert.ok(row.withdrawn_at);
  await denied(
    as(ada, "update messages set content = 'neu', withdrawn_at = null where id = $1", [id]),
  );
  await db.exec(`update messages set withdrawn_at = now() - interval '31 days' where id = '${id}'`);
  await one(ada, "withdraw_message($1)", [crypto.randomUUID()]);
  assert.deepEqual(await own(`select id from messages where id = '${id}'`), []);
});

test("files: only known types that match their ending, up to 5 MB", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  const file = (ext: string, type: string, size: number) =>
    as(
      ada,
      `insert into messages(conversation_id, user_id, content, attachment_url, attachment_type,
        attachment_name, attachment_size) values ($1, $2, '', $3, $4, 'Datei', $5)`,
      [dm, ada, `${ada}/conv-${dm}/${crypto.randomUUID()}.${ext}`, type, size],
    );
  await file("pdf", "application/pdf", 5_000);
  await file("png", "image/png", 5_000);
  await assert.rejects(file("pdf", "text/plain", 5_000), /attachment_path_invalid/);
  await assert.rejects(file("html", "text/html", 5_000), /attachment_type_invalid/);
  await assert.rejects(file("pdf", "application/pdf", 5_242_881), /attachment_size_invalid/);
  const path = (ext: string) => `${ada}/conv-${dm}/${crypto.randomUUID()}.${ext}`;
  assert.equal(await one(ada, "can_write_chat_upload($1)", [path("pdf")]), true);
  assert.equal(await one(ada, "can_write_chat_upload($1)", [path("html")]), false);
  assert.equal(await one(cem, "can_write_chat_upload($1)", [path("pdf")]), false);
});

test("group roles: owner, moderator and member have different rights", async () => {
  await befriend(ada, cem);
  const group = await one<string>(ada, "group_create('Lauftreff', $1)", [[ben, cem]]);
  const change = (user: string, target: string, action: string) =>
    one(user, "group_change($1, $2, $3)", [group, target, action]);
  const [{ id: byAda }, { id: byCem }] = await Promise.resolve([
    (
      await as<{ id: string }>(
        ada,
        "insert into messages(conversation_id, user_id, content) values ($1,$2,'a') returning id",
        [group, ada],
      )
    )[0],
    (
      await as<{ id: string }>(
        cem,
        "insert into messages(conversation_id, user_id, content) values ($1,$2,'c') returning id",
        [group, cem],
      )
    )[0],
  ]);
  await denied(change(ben, cem, "remove"));
  await denied(change(ben, ben, "owner"));
  await denied(one(ben, "withdraw_message($1)", [byCem]));
  await change(ada, ben, "moderator");
  await denied(change(ben, ada, "remove"));
  await denied(change(ben, cem, "moderator"));
  await denied(one(ben, "withdraw_message($1)", [byAda]));
  assert.equal(await one(ben, "withdraw_message($1)", [byCem]), true);
  await denied(change(ben, dia, "add")); // not friends
  await change(ben, cem, "remove");
  await denied(
    as(cem, "insert into messages(conversation_id, user_id, content) values ($1,$2,'x')", [
      group,
      cem,
    ]),
  );
  assert.deepEqual(await as(cem, "select * from group_members($1)", [group]), []);
  await change(ada, ada, "leave");
  assert.deepEqual(
    (await as<{ role: string }>(ben, "select role from group_members($1)", [group])).map(
      (r) => r.role,
    ),
    ["owner"],
  );
  await change(ben, ben, "leave");
  assert.deepEqual(await own(`select id from conversations where id = '${group}'`), []);
});

test("private clubs are reachable only with a personal invitation", async () => {
  const club = crypto.randomUUID();
  await db.exec(`insert into clubs(id, name, code, owner_id) values ('${club}','Nordlicht','NORD22','${ada}');
    insert into club_members(club_id, user_id, role) values ('${club}','${ada}','owner')`);
  await denied(one(ben, "set_club_private($1, true)", [club]));
  await one(ada, "set_club_private($1, true)", [club]);
  await assert.rejects(one(ben, "join_club_by_code('NORD22')"), /nicht gefunden/);
  const inLeague = async (user: string) =>
    (await as(user, "select * from club_league() where club_id = $1", [club])).length;
  assert.deepEqual([await inLeague(ada), await inLeague(ben)], [1, 0]);
  await denied(one(ben, "invite_to_club($1, $2)", [club, ada]));
  await denied(one(ada, "invite_to_club($1, $2)", [club, dia]));
  await one(ada, "invite_to_club($1, $2)", [club, ben]);
  type Overview = { invitations: { id: string; incoming: boolean }[] };
  const [invitation] = (await one<Overview>(ben, "social_overview()")).invitations;
  assert.equal(invitation.incoming, true);
  assert.equal(await one(cem, "answer_club_invitation($1, true)", [invitation.id]), false);
  assert.equal(await one(ben, "answer_club_invitation($1, true)", [invitation.id]), true);
  assert.equal(await inLeague(ben), 1);
  assert.equal(await one(ben, "answer_club_invitation($1, true)", [invitation.id]), false);
});

test("reports need visible content, are kept once and are read by admins only", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  const [{ id }] = await as<{ id: string }>(
    ben,
    "insert into messages(conversation_id, user_id, content) values ($1,$2,'gemein') returning id",
    [dm, ben],
  );
  await denied(one(cem, "report_content('message', $1, 'spam', '')", [id]));
  await denied(one(ben, "report_content('message', $1, 'spam', '')", [id]));
  await one(ada, "report_content('message', $1, 'beleidigung', 'Bitte ansehen')", [id]);
  await one(ada, "report_content('message', $1, 'spam', '')", [id]);
  await denied(as(ada, "select * from list_content_reports()"));
  const reports = await as<{ id: string; excerpt: string; status: string }>(
    dia,
    "select * from list_content_reports()",
  );
  assert.deepEqual(
    reports.map((report) => [report.excerpt, report.status]),
    [["gemein", "open"]],
  );
  await denied(one(ada, "close_content_report($1, 'done')", [reports[0].id]));
  await one(dia, "close_content_report($1, 'done')", [reports[0].id]);
  await db.exec("update content_reports set closed_at = now() - interval '91 days'");
  assert.deepEqual(await as(dia, "select * from list_content_reports()"), []);
});

test("shared challenges count each person separately and only after they joined", async () => {
  await assert.rejects(one(ada, "coop_create('X','pushup',50,7,$1)", [[dia]]), { code: "42501" });
  const id = await one<string>(ada, "coop_create('Gemeinsam 50','pushup',50,7,$1)", [[ben]]);
  type Coop = { id: string; people: { name: string; count: number }[] }[];
  await workout(ada, 11);
  await workout(ben, 99);
  await one(ben, "coop_answer($1, true)", [id]);
  await workout(ben, 7);
  await workout(ben, 40, "squat");
  const [challenge] = await one<Coop>(ben, "coop_list()");
  assert.deepEqual(
    challenge.people.map((person) => [person.name, person.count]),
    [
      ["Ada", 11],
      ["Ben", 7],
    ],
  );
  assert.deepEqual(await one<Coop>(cem, "coop_list()"), []);
  await one(cem, "coop_answer($1, false)", [id]);
  assert.equal((await one<Coop>(ada, "coop_list()")).length, 1);
});

test("one changeable rating per account, never for the own app", async () => {
  const app = crypto.randomUUID();
  await db.exec(`insert into marketplace_apps(id, created_by) values ('${app}','${dia}')`);
  const rate = async (user: string, stars: number | null) =>
    (
      await as<{ average: string; votes: number; mine: number }>(
        user,
        "select * from app_rating($1,$2)",
        [app, stars],
      )
    )[0];
  await rate(ada, 5);
  await rate(ada, 2);
  const now = await rate(ben, 4);
  assert.deepEqual([Number(now.average), now.votes, now.mine], [3, 2, 4]);
  await denied(rate(dia, 5));
  await assert.rejects(rate(ada, 6));
  assert.equal((await rate(ada, 0)).votes, 1);
  await denied(as(ada, "select * from app_rating($1)", [crypto.randomUUID()]));
});

test("shared lists merge simultaneous changes and survive repeated requests", async () => {
  const list = await one<string>(ada, "shared_list_create('Einkauf')");
  const item = (user: string, id: string, action: string, text?: string) =>
    one(user, "shared_list_item($1,$2,$3,$4)", [list, id, action, text ?? null]);
  // Deliberate reverse UUID order: timestamps can tie even with clock_timestamp().
  const milk = "00000000-0000-4000-8000-000000000052";
  const bread = "00000000-0000-4000-8000-000000000051";
  await denied(item(ben, milk, "add", "Milch"));
  await denied(one(ada, "shared_list_share($1,$2,true)", [list, dia]));
  await one(ada, "shared_list_share($1,$2,true)", [list, ben]);
  await item(ada, milk, "add", "Milch");
  await item(ben, bread, "add", "Brot");
  await item(ben, bread, "add", "Brot");
  await item(ada, bread, "done");
  await item(ben, milk, "done");
  type Item = { id: string; text: string; done: boolean };
  type Lists = { id: string; items: Item[] }[];
  const items = async (user: string) =>
    (await one<Lists>(user, "my_shared_lists()")).find((entry) => entry.id === list)!.items;
  const expected = [
    { id: bread, text: "Brot", done: true },
    { id: milk, text: "Milch", done: true },
  ];
  const actual = await items(ada);
  // Both independent changes survive, and retrying an ID does not duplicate it.
  assert.deepEqual(
    [...actual].sort((a, b) => a.id.localeCompare(b.id)),
    expected,
  );
  // The documented query order is completion, creation time, then ID—not the
  // scheduling order of two requests whose clock timestamps happen to be equal.
  assert.deepEqual(
    actual,
    (
      await db.query<Item>(
        "select id, text, done from public.shared_list_items where list_id = $1 order by done, created_at, id",
        [list],
      )
    ).rows,
  );
  // Force a timestamp tie in the throwaway fixture and verify both participants
  // get the same stable order, independent of the physical insertion order.
  await db.query(
    "update public.shared_list_items set created_at = '2026-01-01T00:00:00Z' where list_id = $1",
    [list],
  );
  assert.deepEqual(await items(ada), expected);
  assert.deepEqual(await items(ben), expected);
  await denied(one(ben, "shared_list_share($1,$2,false)", [list, ada]));
  await one(ben, "shared_list_share($1,$2,false)", [list, ben]);
  assert.deepEqual(await one<Lists>(ben, "my_shared_lists()"), []);
});

test("a game save is never replaced by a device that did not know the newest one", async () => {
  const write = (user: string, revision: number, score: number) =>
    one<number | null>(user, "game_save_write('neonhain', 0, $1::jsonb, $2)", [
      JSON.stringify({ score }),
      revision,
    ]);
  assert.equal(await write(ada, 0, 1), 1);
  assert.equal(await write(ada, 0, 2), null);
  assert.equal(await write(ada, 1, 3), 2);
  assert.equal(await write(ada, 1, 4), null);
  const [saved] = await as<{ data: { score: number } }>(
    ada,
    "select * from game_save_read('neonhain', 0)",
  );
  assert.equal(saved.data.score, 3);
  assert.deepEqual(await as(ben, "select * from game_save_read('neonhain', 0)"), []);
});

test("devices: only own sessions, and never the one in use", async () => {
  const [here, there, foreign] = [1, 2, 3].map(() => crypto.randomUUID());
  await db.exec(`insert into auth.sessions(id, user_id, user_agent) values
    ('${here}','${ada}','Hier'), ('${there}','${ada}','Dort'), ('${foreign}','${ben}','Fremd')`);
  const claims = { session_id: here };
  const list = await as<{ device: string; current: boolean }>(
    ada,
    "select * from my_sessions()",
    [],
    claims,
  );
  assert.deepEqual(
    list.map((one) => [one.device, one.current]),
    [
      ["Hier", true],
      ["Dort", false],
    ],
  );
  assert.equal(await one(ada, "end_session($1)", [foreign], claims), false);
  assert.equal(await one(ada, "end_session($1)", [here], claims), false);
  assert.equal(await one(ada, "end_session($1)", [there], claims), true);
  assert.equal((await own("select id from auth.sessions")).length, 2);
});

test("device owner RPCs reject account switches and expired or absent caller sessions", async () => {
  const [here, there, foreign, expired] = Array.from({ length: 4 }, () => crypto.randomUUID());
  await db.exec(`insert into auth.sessions(id,user_id,user_agent,not_after) values
    ('${here}','${cem}','Hier',null), ('${there}','${cem}','Dort',null),
    ('${foreign}','${ben}','Fremd',null), ('${expired}','${cem}','Abgelaufen',now()-interval '1 second')`);
  const claims = { session_id: here };
  const rows = await as<{ id: string; current: boolean }>(
    cem,
    "select * from public.account_devices_read_for_owner($1)",
    [cem],
    claims,
  );
  assert.deepEqual(
    rows.map((one) => [one.id, one.current]),
    [
      [here, true],
      [there, false],
    ],
  );
  await denied(as(cem, "select * from public.account_devices_read_for_owner($1)", [ben], claims));
  await denied(as(cem, "select * from public.account_devices_read_for_owner($1)", [cem], {}));
  await denied(
    as(cem, "select * from public.account_devices_read_for_owner($1)", [cem], {
      session_id: expired,
    }),
  );
  await denied(
    as(cem, "select * from public.account_devices_read_for_owner($1)", [cem], {
      session_id: foreign,
    }),
  );
  await denied(one(cem, "account_device_end_for_owner($1,$2)", [ben, there], claims));
  await denied(
    one(cem, "account_device_end_for_owner($1,$2)", [cem, there], { session_id: expired }),
  );
  await denied(
    one(cem, "account_device_end_for_owner($1,$2)", [cem, there], {
      ...claims,
      is_anonymous: true,
    }),
  );
  assert.equal(
    await one(cem, "account_device_end_for_owner($1,$2)", [cem, foreign], claims),
    false,
  );
  assert.equal(await one(cem, "account_device_end_for_owner($1,$2)", [cem, here], claims), false);
  assert.equal(await one(cem, "account_device_end_for_owner($1,$2)", [cem, there], claims), true);
  assert.deepEqual(
    (
      await db.query("select id from auth.sessions where id=any($1::uuid[]) order by id", [
        [here, there, foreign, expired],
      ])
    ).rows.map((row) => row.id),
    [here, foreign, expired].sort(),
  );
  const open = await own(`select proname from pg_proc where pronamespace='public'::regnamespace
    and proname in ('my_sessions','end_session','account_devices_read_for_owner','account_device_end_for_owner')
    and (prosecdef or has_function_privilege('anon', oid, 'execute'))`);
  assert.deepEqual(open, []);
});

test("blocking ends contact in both directions until it is lifted", async () => {
  const dm = await one<string>(ada, "get_or_create_dm($1)", [ben]);
  await one(ada, "set_block($1, true)", [ben]);
  await denied(
    as(ben, "insert into messages(conversation_id, user_id, content) values ($1,$2,'x')", [
      dm,
      ben,
    ]),
  );
  await denied(one(ben, "get_or_create_dm($1)", [ada]));
  for (const [a, b] of [
    [ada, ben],
    [ben, ada],
  ])
    await denied(own(`insert into friendships(requester_id, addressee_id) values ('${a}','${b}')`));
  type Overview = { blocked: { name: string }[] };
  assert.deepEqual(
    (await one<Overview>(ada, "social_overview()")).blocked.map((b) => b.name),
    ["Ben"],
  );
  // The blocked person is not told.
  assert.deepEqual((await one<Overview>(ben, "social_overview()")).blocked, []);
  await one(ben, "set_block($1, false)", [ada]);
  await denied(
    own(`insert into friendships(requester_id, addressee_id) values ('${ben}','${ada}')`),
  );
  await one(ada, "set_block($1, false)", [ben]);
  await befriend(ben, ada);
  assert.equal(await one(ben, "get_or_create_dm($1)", [ada]), dm);
});

test("every health value keeps its own origin, whatever the browser claims", async () => {
  const save = (columns: string, values: string, update: string) =>
    as(
      ada,
      `insert into health_entries(user_id, day, ${columns}) values ('${ada}', '2026-12-20', ${values})
       on conflict (user_id, day) do update set ${update}`,
    );
  await save("steps, source", "5000, 'health_connect'", "steps = 5000, source = 'health_connect'");
  await save("sleep_min, source", "430, 'watch'", "sleep_min = 430, source = 'watch'");
  await save(
    "weight_kg, source",
    "70, 'manual'",
    `weight_kg = 70, source = 'manual', origins = '{"steps":"manual"}'`,
  );
  const [entry] = await as<{ origins: Record<string, string> }>(
    ada,
    "select * from my_health_origins()",
  );
  assert.deepEqual(entry.origins, {
    steps: "health_connect",
    sleep_min: "watch",
    weight_kg: "manual",
  });
  assert.equal((await as(ben, "select * from my_health_origins()")).length, 0);
});

test("Blind Vote uses real Nexus group membership and returns only a closed aggregate", async () => {
  const group = await one<string>(ada, "group_create('Blind Vote test', $1)", [[ben, cem]]);
  const id = "00000000-0000-4000-8000-000000000124";
  const before = await own("select count(*) as count from public.messages");
  assert.equal(
    await one(ada, "alo_nexus_blind_vote_create($1,$2,$3,$4)", [ada, group, id, "Test?"]),
    true,
  );
  const list = (user: string) =>
    one<{ yes: number | null; no: number | null; voted: boolean }[]>(
      user,
      "alo_nexus_blind_vote_list($1,$2)",
      [user, group],
    );
  await denied(list(dia));
  await denied(as(ada, "select * from alo_nexus_vote_private.ballots"));
  for (const [user, choice] of [
    [ada, true],
    [ben, false],
    [cem, true],
  ] as const) {
    assert.equal(
      await one(user, "alo_nexus_blind_vote_cast($1,$2,$3,$4)", [user, group, id, choice]),
      true,
    );
    assert.equal((await list(user))[0].yes, null);
  }
  assert.equal(await one(ben, "alo_nexus_blind_vote_close($1,$2,$3)", [ben, group, id]), false);
  assert.equal(await one(ada, "alo_nexus_blind_vote_close($1,$2,$3)", [ada, group, id]), true);
  assert.deepEqual([(await list(cem))[0].yes, (await list(cem))[0].no], [2, 1]);
  assert.equal((await list(cem))[0].voted, false);
  assert.deepEqual(await own("select count(*) as count from public.messages"), before);
});
