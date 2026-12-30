import { readFileSync, readdirSync } from "node:fs";
import type { Page, Route } from "@playwright/test";
import { xpToLevel } from "../../src/lib/level";
import { answerStorage, chatFunctions, chatTables } from "./filled-chat";

type Row = Record<string, unknown>;

const me = "00000000-0000-4000-8000-000000000001";
const id = (group: number, index: number) =>
  `00000000-0000-4000-8${String(group).padStart(3, "0")}-${String(index).padStart(12, "0")}`;
const day = 86_400_000;
/** Noon keeps every entry on the same calendar day, whatever the time zone. */
const ago = (days: number, hours = 0) => {
  const date = new Date(Date.now() - days * day);
  if (days > 0) date.setHours(12, 0, 0, 0);
  return new Date(date.getTime() - hours * 3_600_000).toISOString();
};
const date = (days: number) => {
  const value = new Date(Date.now() - days * day);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};

/** Reads the catalogue rows (exercises, programs, …) a migration inserts. */
function seeded(table: string): Row[] {
  const rows = new Map<string, Row>();
  for (const file of readdirSync("supabase/migrations").sort()) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    const insert = new RegExp(`insert into public\\.${table}\\s*\\(([^)]*)\\)\\s*values`, "gi");
    for (const match of sql.matchAll(insert)) {
      const columns = match[1].split(",").map((name) => name.trim());
      const values = /\s*(?:--[^\n]*\n\s*)*\(((?:'(?:[^']|'')*'|[^'()])*)\)\s*(,?)/y;
      values.lastIndex = match.index + match[0].length;
      for (let row = values.exec(sql); row; row = row[2] ? values.exec(sql) : null) {
        const cells = [...row[1].matchAll(/'((?:[^']|'')*)'(?:::\w+)?|([^',\s][^,]*)/g)];
        if (cells.length !== columns.length) continue;
        const entry: Row = {};
        columns.forEach((column, index) => {
          const [, text, bare] = cells[index];
          entry[column] =
            text !== undefined
              ? /^[[{].*[\]}]$/s.test(text)
                ? JSON.parse(text.replaceAll("''", "'"))
                : text.replaceAll("''", "'")
              : /^null$/i.test(bare.trim())
                ? null
                : /^(true|false)$/i.test(bare.trim())
                  ? /^true$/i.test(bare.trim())
                  : Number(bare);
        });
        rows.set(String(entry.id ?? rows.size), { created_at: ago(200), ...entry });
      }
    }
  }
  return [...rows.values()];
}

const people = [
  "Mia Sommerfeld-Rautenberg",
  "Jonas",
  "Leonie K.",
  "Emre",
  "Friederike von Hohenstein",
  "Tom",
].map((name, index) => ({ id: id(1, index + 1), name }));

const xp = (index: number) => 18_420 - index * 1_930;

const profile = (user: string, name: string, index: number): Row => ({
  id: user,
  display_name: name,
  avatar_url: null,
  battle_losses: 4 + index,
  battle_rating: 1240 - index * 37,
  battle_wins: 11 - index,
  best_count: 42 - index * 3,
  birth_year: null,
  bubble_color: null,
  coins: 385,
  created_at: ago(180),
  current_streak: index % 3 === 0 ? 12 : index,
  daily_goal: 40,
  haptics_enabled: true,
  height_cm: 178,
  invited_by: null,
  last_seen_at: ago(0, index),
  last_workout_date: date(index),
  level: xpToLevel(xp(index)),
  longest_streak: 27 - index,
  onboarded: true,
  personal_bests: { pushup: 42 - index * 3, squat: 60, plank: 140 },
  public_enabled: false,
  public_slug: null,
  sex: null,
  share_activity: true,
  sound_enabled: true,
  status_text: null,
  streak_freeze_week: null,
  streak_freezes: 1,
  theme: "glacier",
  updated_at: ago(0),
  weight_kg: 74.5,
  xp: xp(index),
});

/** A round through made-up streets, a position about every twenty metres. */
function runRoute(metres: number, turn: number) {
  const steps = Math.round(metres / 20);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const angle = (step / steps) * 2 * Math.PI + turn;
    const radius = (metres / 6.6) * (1 + 0.22 * Math.sin(3 * angle) + 0.08 * Math.sin(7 * angle));
    const e = Math.round((step / steps) * metres * 345 + 9_000 * Math.sin(angle * 2));
    return {
      lat: 52.51 + (radius * Math.sin(angle)) / 111_195,
      lon: 13.37 + (radius * Math.cos(angle)) / 67_700,
      t: Date.now() - 86_400_000 + e,
      d: Math.round((step / steps) * metres),
      e: Math.max(0, e),
    };
  });
}

/** An account that has been in use for months: training, health, friends, battles, messages. */
export function filledAccount(): Record<string, Row[]> {
  const exercises = ["pushup", "squat", "plank", "situp", "pushup", "burpee"];
  const workouts = Array.from({ length: 96 }, (_, index) => {
    const exercise_id = exercises[index % exercises.length];
    const count = exercise_id === "plank" ? 45 + (index % 9) * 11 : 12 + ((index * 7) % 31);
    return {
      id: id(2, index + 1),
      user_id: me,
      exercise_id,
      count,
      clean_reps: count - (index % 4),
      duration_ms: count * (exercise_id === "plank" ? 1_000 : 2_300),
      form_score: 3.4 + (index % 16) / 10,
      rpe: 5 + (index % 5),
      created_at: ago(Math.floor(index * 0.9), index % 3),
    };
  });
  const perDay = new Map<string, Row>();
  for (const workout of workouts) {
    const key = workout.created_at.slice(0, 10);
    const stats = perDay.get(key) ?? {
      id: id(3, perDay.size + 1),
      user_id: me,
      day: key,
      sessions: 0,
      total_reps: 0,
      total_duration_ms: 0,
      created_at: workout.created_at,
      updated_at: workout.created_at,
    };
    stats.sessions = Number(stats.sessions) + 1;
    stats.total_reps = Number(stats.total_reps) + workout.count;
    stats.total_duration_ms = Number(stats.total_duration_ms) + workout.duration_ms;
    perDay.set(key, stats);
  }
  const profiles = [
    profile(me, "Alex", 0),
    ...people.map((person, index) => profile(person.id, person.name, index + 1)),
  ];
  const season = id(4, 1);
  const club = id(5, 1);
  const program = id(6, 1);
  const plan = id(7, 1);
  const monday = (new Date().getDay() + 6) % 7;
  return {
    ...chatTables({ id: me, name: "Alex" }, people),
    exercises: seeded("exercises"),
    achievements: seeded("achievements"),
    programs: seeded("programs"),
    program_days: seeded("program_days").map((row, index) => ({ ...row, id: id(8, index + 1) })),
    challenges: seeded("challenges").map((row) => ({ active: true, ...row })),
    shop_items: seeded("shop_items"),
    profiles,
    public_profiles: profiles,
    workouts,
    daily_stats: [...perDay.values()],
    health_entries: Array.from({ length: 60 }, (_, index) => ({
      id: id(9, index + 1),
      user_id: me,
      day: date(index),
      steps: 4_200 + ((index * 1_373) % 9_800),
      sleep_min: 380 + ((index * 37) % 130),
      active_kcal: 210 + ((index * 53) % 420),
      weight_kg: index % 3 === 0 ? 74.5 + index * 0.05 : null,
      source: "manual",
      created_at: ago(index),
      updated_at: ago(index),
    })),
    runs: Array.from({ length: 14 }, (_, index) => ({
      id: id(10, index + 1),
      user_id: me,
      distance_m: 3_200 + ((index * 830) % 7_400),
      duration_ms: (3_200 + ((index * 830) % 7_400)) * 345,
      calories: 230 + index * 14,
      note: index === 1 ? "Gegenwind am Fluss, danach locker ausgelaufen" : null,
      // Alo has kept routes with distances only for some time; older runs have none.
      path: index < 4 ? runRoute(3_200 + ((index * 830) % 7_400), index) : [],
      created_at: ago(index * 3 + 1),
    })),
    friendships: people.map((person, index) => ({
      id: id(11, index + 1),
      requester_id: index % 2 && index < 5 ? me : person.id,
      addressee_id: index % 2 && index < 5 ? person.id : me,
      status: index === 5 ? "pending" : "accepted",
      created_at: ago(40 + index),
      updated_at: ago(30 + index),
    })),
    battles: people.slice(0, 5).map((person, index) => ({
      id: id(12, index + 1),
      code: `ALO${index}7`,
      host_id: me,
      guest_id: person.id,
      host_count: 31 + index,
      guest_count: 29 + index * 2,
      // The third one ends level, 33 to 33.
      winner_id: index < 2 ? me : index === 2 ? null : person.id,
      status: "finished",
      mode: ["timed", "first_to", "sprint", "endurance"][index % 4],
      duration_s: 60,
      target_reps: 30,
      is_bot: false,
      rematch_of: null,
      started_at: ago(index + 1),
      ends_at: ago(index + 1),
      created_at: ago(index + 1),
      updated_at: ago(index + 1),
    })),
    seasons: [
      {
        id: season,
        name: "Saison 1",
        starts_on: date(20),
        ends_on: date(-22),
        active: true,
        created_at: ago(20),
      },
    ],
    season_scores: [me, ...people.map((person) => person.id)].map((user, index) => ({
      id: id(13, index + 1),
      season_id: season,
      user_id: user,
      points: 2_140 - index * 265,
      league: index < 2 ? "gold" : "silver",
      created_at: ago(20),
      updated_at: ago(0),
    })),
    clubs: [
      {
        id: club,
        name: "Frühaufsteher Sportverein Blankenese",
        motto: "Vor dem ersten Kaffee sind wir schon fertig",
        code: "FRUEH7",
        color: "#3b82f6",
        owner_id: me,
        weekly_goal: 2_500,
        created_at: ago(60),
        updated_at: ago(1),
      },
    ],
    club_members: [me, ...people.slice(0, 4).map((person) => person.id)].map((user, index) => ({
      id: id(14, index + 1),
      club_id: club,
      user_id: user,
      role: index ? "member" : "owner",
      created_at: ago(60 - index),
    })),
    club_posts: [
      [me, "Wer ist morgen um sechs am Elbstrand dabei?"],
      [people[0].id, "Ich! Und danach Frühstück für alle, die durchhalten."],
      [people[1].id, "Neuer Bestwert: 42 Liegestütze am Stück."],
    ].map(([user, body], index) => ({
      id: id(24, index + 1),
      club_id: club,
      user_id: user,
      kind: "text",
      body,
      created_at: ago(index),
    })),
    user_programs: [
      {
        id: program,
        user_id: me,
        program_id: "starter14",
        current_day: 6,
        started_on: date(6),
        completed_at: null,
        created_at: ago(6),
        updated_at: ago(0),
      },
    ],
    user_program_days: [1, 2, 3, 4, 5].map((index) => ({
      id: id(15, index),
      user_id: me,
      user_program_id: program,
      day_index: index,
      reps_done: 15 + index,
      completed_at: ago(6 - index),
      created_at: ago(6 - index),
    })),
    user_achievements: ["reps_10", "reps_100", "reps_1000", "streak_7"].map((name, index) => ({
      id: id(16, index + 1),
      user_id: me,
      achievement_id: name,
      seen: true,
      unlocked_at: ago(100 - index * 20),
      created_at: ago(100 - index * 20),
      updated_at: ago(100 - index * 20),
    })),
    training_plans: [
      {
        id: plan,
        user_id: me,
        week_start: date(monday),
        summary: "Drei Krafttage, ein Rumpftag, dazwischen Erholung.",
        model: null,
        created_at: ago(monday),
        updated_at: ago(monday),
      },
    ],
    plan_days: ["Push", "Core", "Rest", "Beine", "Push", "Rest", "Core"].map((focus, index) => ({
      id: id(17, index + 1),
      plan_id: plan,
      user_id: me,
      day: date(monday - index),
      focus,
      exercise_id: { Push: "pushup", Core: "plank", Beine: "squat" }[focus] ?? null,
      sets: focus === "Rest" ? 0 : 3,
      reps: focus === "Rest" ? 0 : 12,
      rest_s: focus === "Rest" ? 0 : 75,
      note: focus === "Rest" ? "Locker bleiben." : "Saubere Technik vor Tempo.",
      created_at: ago(monday),
    })),
    postfach_items: [
      ["friend_request", { from_name: people[5].name }],
      [
        "battle_invitation",
        { from_name: people[0].name, mode: "timed", duration_s: 60, expires_at: ago(-1) },
      ],
      ["missed_call", { from_name: people[1].name, call_kind: "video" }],
      ["friend_accepted", { from_name: people[4].name }],
      ["battle_accepted", { from_name: people[2].name, mode: "sprint" }],
    ].map(([kind, payload], index) => ({
      id: id(18, index + 1),
      user_id: me,
      kind,
      from_user_id: people[index].id,
      ref_id: id(20, index + 1),
      payload,
      read_at: index > 2 ? ago(1) : null,
      resolution: index > 2 ? "accepted" : null,
      resolved_at: index > 2 ? ago(1) : null,
      created_at: ago(index),
    })),
    coach_advice: [],
    user_items: [],
    user_challenges: [],
    battle_reps: [],
  };
}

const functions: Record<string, (tables: Record<string, Row[]>, input: Row) => unknown> = {
  ...chatFunctions(people),
  has_global_role: () => false,
  get_friend_public_profiles: ({ profiles }, { p_user_ids }) =>
    profiles.filter((entry) => (p_user_ids as string[]).includes(String(entry.id))),
  get_my_friend_code: () => "ANNA42KM",
  get_my_incoming_calls: () => [],
  get_my_pending_battle_invitations: () => [
    {
      invitation_id: id(19, 1),
      sender_id: people[0].id,
      sender_display_name: people[0].name,
      sender_avatar_url: null,
      mode: "timed",
      duration_s: 60,
      target_reps: 30,
      created_at: ago(0, 1),
      expires_at: ago(-1),
    },
  ],
  get_my_sent_friend_battle_invitations: () => [],
  get_my_sent_friend_requests: () => [],
  club_week_stats: ({ club_members, profiles }) =>
    club_members.map((member, index) => ({
      user_id: member.user_id,
      display_name: profiles.find((entry) => entry.id === member.user_id)?.display_name,
      avatar_url: null,
      level: profiles.find((entry) => entry.id === member.user_id)?.level,
      reps: 640 - index * 118,
    })),
  club_league: ({ clubs }) => [
    ...clubs.map((club) => ({ ...club, club_id: club.id, members: 5, week_reps: 2_020 })),
    {
      club_id: id(5, 2),
      name: "Eisenhart",
      color: "#ef4444",
      members: 11,
      week_reps: 1_610,
      weekly_goal: 3_000,
    },
  ],
};

function matches(row: Row, column: string, condition: string): boolean {
  const [operator, ...rest] = condition.split(".");
  const wanted = rest.join(".");
  if (operator === "not") return !matches(row, column, wanted);
  const value = row[column];
  const compare = () =>
    typeof value === "number"
      ? value - Number(wanted)
      : typeof value === "string" &&
          /^\d{4}-\d\d-\d\d/.test(value) &&
          value.length !== wanted.length
        ? Date.parse(value) - Date.parse(wanted)
        : String(value).localeCompare(wanted);
  switch (operator) {
    case "eq":
      return String(value) === wanted;
    case "neq":
      return String(value) !== wanted;
    case "is":
      return String(value) === wanted;
    case "in":
      return wanted
        .slice(1, -1)
        .split(",")
        .map((entry) => entry.replace(/^"|"$/g, ""))
        .includes(String(value));
    case "gt":
      return value != null && compare() > 0;
    case "gte":
      return value != null && compare() >= 0;
    case "lt":
      return value != null && compare() < 0;
    case "lte":
      return value != null && compare() <= 0;
    default:
      return true;
  }
}

/** Answers reads and writes like the real backend would, for the few forms the app uses. */
function inOrder(rows: Row[], order: string | null): Row[] {
  for (const part of (order ?? "").split(",").filter(Boolean).reverse()) {
    const [column, direction] = part.split(".");
    const turn = direction === "desc" ? -1 : 1;
    rows = [...rows].sort((a, b) => {
      const [first, second] = [a[column], b[column]];
      if (typeof first === "number" && typeof second === "number") return (first - second) * turn;
      return String(first).localeCompare(String(second)) * turn;
    });
  }
  return rows;
}

type Embed = { alias: string; table: string; column: string };

/** Related rows in `select`, for example `latest:messages!messages_room_id_fkey(content)`. */
const readEmbeds = (params: URLSearchParams): Embed[] =>
  [...(params.get("select") ?? "").matchAll(/(\w+):(\w+)!\2_(\w+)_fkey\(/g)].map(
    ([, alias, table, column]) => ({ alias, table, column }),
  );

function embedded(
  row: Row,
  tables: Record<string, Row[]>,
  { alias, table, column }: Embed,
  params: URLSearchParams,
): Row[] {
  const own = [...params].flatMap(([key, value]) =>
    key.startsWith(`${alias}.`) ? [[key.slice(alias.length + 1), value]] : [],
  );
  const rows = (tables[table] ?? []).filter(
    (child) =>
      child[column] === row.id &&
      own.every(([key, value]) => ["order", "limit"].includes(key) || matches(child, key, value)),
  );
  return inOrder(rows, params.get(`${alias}.order`)).slice(
    0,
    Number(params.get(`${alias}.limit`) ?? Infinity),
  );
}

function answer(route: Route, tables: Record<string, Row[]>, headers: Record<string, string>) {
  const request = route.request();
  const url = new URL(request.url());
  const name = url.pathname.split("/").pop() ?? "";
  if (url.pathname.includes("/rpc/")) {
    const call = functions[name];
    return route.fulfill({
      json: call ? call(tables, request.postDataJSON() ?? {}) : null,
      headers,
    });
  }
  const table = (tables[name] ??= []);
  const embeds = readEmbeds(url.searchParams);
  const reserved = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "or"]);
  let rows = table.filter((row) =>
    [...url.searchParams].every(
      ([column, condition]) =>
        reserved.has(column) ||
        embeds.some(({ alias }) => column.startsWith(`${alias}.`)) ||
        matches(row, column, condition),
    ),
  );
  const either = url.searchParams.get("or");
  if (either) {
    const parts = either.slice(1, -1).split(/,(?![^(]*\))/);
    rows = rows.filter((row) =>
      parts.some((part) => {
        const [column, ...condition] = part.split(".");
        return matches(row, column, condition.join("."));
      }),
    );
  }
  if (request.method() === "POST") {
    const body = request.postDataJSON() as Row | Row[];
    const known = new Set(table.map((row) => row.id));
    if (
      [body].flat().some((row) => row.id && known.has(row.id)) &&
      !url.searchParams.has("on_conflict")
    )
      return route.fulfill({
        status: 409,
        json: { code: "23505", message: "duplicate key value violates unique constraint" },
        headers,
      });
    rows = [body].flat().map((row) => ({ id: crypto.randomUUID(), created_at: ago(0), ...row }));
    table.push(...rows);
  } else if (request.method() === "PATCH") {
    for (const row of rows) Object.assign(row, request.postDataJSON());
  } else if (request.method() === "DELETE") {
    tables[name] = table.filter((row) => !rows.includes(row));
  }
  rows = inOrder(rows, url.searchParams.get("order"));
  const total = rows.length;
  const start = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number(url.searchParams.get("limit") ?? Infinity);
  rows = rows.slice(start, start + limit).map((row) => ({
    ...row,
    ...Object.fromEntries(
      embeds.map((embed) => [embed.alias, embedded(row, tables, embed, url.searchParams)]),
    ),
  }));
  const single = (request.headers().accept ?? "").includes("vnd.pgrst.object");
  if (single && !rows.length)
    return route.fulfill({
      status: 406,
      json: { code: "PGRST116", message: "no rows", details: "The result contains 0 rows" },
      headers,
    });
  return route.fulfill({
    json: single ? rows[0] : rows,
    headers: { ...headers, "content-range": `${start}-${start + rows.length - 1}/${total}` },
  });
}

/** Gives the signed-in test account a full backend. Later routes win over the empty one. */
export async function fillAccount(page: Page) {
  const tables = filledAccount();
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
    "access-control-expose-headers": "content-range",
  };
  await page.route("**/rest/v1/**", (route) => answer(route, tables, headers));
  await page.route("**/storage/v1/**", (route) => answerStorage(route, headers));
  return tables;
}
