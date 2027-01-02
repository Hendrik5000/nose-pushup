// Build-only offline fixture for the isolated emulator package. Never imported by production client.js.
const REVIEW_UID = "00000000-0000-4000-8000-000000000001";
const FRIEND_UID = "00000000-0000-4000-8000-000000000002";
const ROOM_ID = "00000000-0000-4000-8000-000000000003";
const blocked = () => ({
  data: null,
  error: { message: "Offline-UI-Test: Diese Aktion ist deaktiviert." },
});
const ok = (data) => ({ data, error: null });
const copy = (value) => JSON.parse(JSON.stringify(value));

function fixtureDay() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function fixtureRows(day) {
  const at = (hours) => day + "T" + hours + ":00:00Z";
  return {
    profiles: [
      {
        id: REVIEW_UID,
        display_name: "Alo Test",
        avatar_url: null,
        level: 4,
        xp: 450,
        current_streak: 5,
        longest_streak: 7,
        battle_wins: 2,
        battle_losses: 1,
        daily_goal: 100,
        best_count: 20,
        personal_bests: { pushup: 20, plank: 95, cali_planche_lean: 30 },
      },
    ],
    // A real profile-look controller read against the deterministic, private fixture row.
    alo_account_preferences: [
      {
        user_id: REVIEW_UID,
        key: "profile-look",
        revision: 1,
        value: { banner: 2, frame: true, place: 17, picture: "" },
      },
    ],
    public_profiles: [
      {
        id: REVIEW_UID,
        display_name: "Alo Test",
        xp: 450,
        level: 4,
        current_streak: 5,
        best_count: 40,
        battle_wins: 2,
      },
      {
        id: FRIEND_UID,
        display_name: "Testkontakt",
        xp: 300,
        level: 3,
        current_streak: 2,
        best_count: 25,
        battle_wins: 0,
      },
    ],
    rooms: [
      {
        id: ROOM_ID,
        name: "Test-Lounge",
        description: "Synthetischer Testraum",
        created_at: at("09"),
      },
    ],
    messages: [
      {
        id: "00000000-0000-4000-8000-000000000004",
        room_id: ROOM_ID,
        conversation_id: null,
        user_id: FRIEND_UID,
        content: "Willkommen im Offline-Test.",
        created_at: at("09"),
        edited_at: null,
        reply_to_id: null,
        attachment_url: null,
        attachment_type: null,
        attachment_name: null,
      },
      {
        id: "00000000-0000-4000-8000-000000000005",
        room_id: ROOM_ID,
        conversation_id: null,
        user_id: REVIEW_UID,
        content: "Das sind ausschließlich synthetische Nachrichten.",
        created_at: at("10"),
        edited_at: null,
        reply_to_id: null,
        attachment_url: null,
        attachment_type: null,
        attachment_name: null,
      },
    ],
    message_reactions: [],
    friendships: [],
    daily_stats: [{ user_id: REVIEW_UID, day, sessions: 2, total_reps: 40 }],
    // Same deterministic exercise sample in the Web visual fixture. No real account data.
    exercises: [
      {
        id: "pushup",
        icon: "💪",
        name: "Push-Ups",
        description: "Liegestütze",
        detection_type: "touch",
        unit: "reps",
        sort_order: 1,
      },
      {
        id: "situp",
        icon: "💪",
        name: "Sit-Ups",
        description: "Bauch",
        detection_type: "touch",
        unit: "reps",
        sort_order: 2,
      },
      {
        id: "squat",
        icon: "💪",
        name: "Squats",
        description: "Kniebeuge",
        detection_type: "motion_vertical",
        unit: "reps",
        sort_order: 3,
      },
      {
        id: "plank",
        icon: "💪",
        name: "Plank",
        description: "Halten",
        detection_type: "timer",
        unit: "seconds",
        sort_order: 4,
      },
      {
        id: "burpee",
        icon: "💪",
        name: "Burpees",
        description: "Sprung",
        detection_type: "combo",
        unit: "reps",
        sort_order: 5,
      },
    ],
    workouts: [
      {
        id: "00000000-0000-4000-8000-000000000006",
        user_id: REVIEW_UID,
        exercise_id: "pushup",
        count: 10,
        duration_ms: 45000,
        created_at: "2026-10-01T10:00:00Z",
        exercises: { name: "Push-Ups" },
      },
      {
        id: "00000000-0000-4000-8000-000000000007",
        user_id: REVIEW_UID,
        exercise_id: "pushup",
        count: 20,
        duration_ms: 50000,
        created_at: "2026-09-01T10:00:00Z",
        exercises: { name: "Push-Ups" },
      },
    ],
    health_entries: [
      {
        user_id: REVIEW_UID,
        day,
        steps: 6200,
        active_kcal: 300,
        weight_kg: null,
        sleep_min: 420,
        source: "manual",
      },
    ],
    postfach_items: [],
    alo_records: [],
    friend_app_shares: [],
    programs: [],
    program_days: [],
    user_programs: [],
    user_program_days: [],
  };
}

// Separate scoped synthetic dataset for the sleep comparison so the previous
// exercise/Character screen fixture stays identical. It is not a real account
// history, and only the exact owner/range constrained read can reach it.
function sleepFixtureRows(day) {
  const workouts = [],
    health_entries = [];
  for (let i = 0; i < 6; i++) {
    const at = new Date(day + "T12:00:00Z");
    at.setUTCDate(at.getUTCDate() - 15 + i);
    const date = at.toISOString().slice(0, 10);
    workouts.push({
      id: "00000000-0000-4000-8100-" + String(i + 1).padStart(12, "0"),
      user_id: REVIEW_UID,
      exercise_id: i === 1 ? "cali_pseudo_pushup" : "pushup",
      count: i < 3 ? 30 : 20,
      created_at: at.toISOString(),
    });
    health_entries.push({
      user_id: REVIEW_UID,
      day: date,
      sleep_min: i < 3 ? 480 : 360,
    });
  }
  workouts.push({
    ...workouts[0],
    id: "00000000-0000-4000-8100-000000000007",
    exercise_id: "plank",
    count: 1000,
  });
  return { workouts, health_entries };
}
const sleepColumns = Object.freeze({
  workouts: "id,user_id,created_at,exercise_id,count",
  health_entries: "user_id,day,sleep_min",
});

class FixtureQuery {
  constructor(rows, table, sleepRows) {
    this.rows = rows;
    this.table = table;
    this.sleepRows = sleepRows;
    this.sleepScope = null;
    this.trainingScope = null;
    this.exactHeadCount = false;
    this.countScope = {
      room: false,
      nullConversation: false,
      ownerExcluded: false,
      workoutOwner: false,
    };
    this.failed = !Array.isArray(rows);
    this.filters = [];
    this.orders = [];
    this.start = 0;
    this.end = undefined;
    this.singular = null;
  }
  select(columns, options) {
    if (this.sleepScope || this.trainingScope) return this.deny();
    if (
      this.table === "workouts" &&
      columns === "user_id,exercise_id,count,created_at" &&
      !options?.head &&
      !options?.count
    ) {
      this.trainingScope = { owner: false, exercise: false, lower: null, upper: null, size: false };
      return this;
    }
    if (
      Object.hasOwn(sleepColumns, this.table) &&
      columns === sleepColumns[this.table] &&
      !options?.head &&
      !options?.count
    ) {
      this.rows = this.sleepRows;
      this.sleepScope = { owner: false, lower: null, upper: null, size: false };
      return this;
    }
    if (options?.head || options?.count) {
      // Only the exact synthetic unread fallback and owner workout count are supported.
      if (
        !["messages", "workouts"].includes(this.table) ||
        columns !== "id" ||
        options.head !== true ||
        options.count !== "exact"
      )
        return this.deny();
      this.exactHeadCount = true;
    }
    return this;
  }
  eq(key, value) {
    if (this.trainingScope) {
      if (key === "user_id" && value === REVIEW_UID && !this.trainingScope.owner)
        this.trainingScope.owner = true;
      else if (key === "exercise_id" && value === "pushup" && !this.trainingScope.exercise)
        this.trainingScope.exercise = true;
      else return this.deny();
    }
    if (this.sleepScope) {
      if (key !== "user_id" || value !== REVIEW_UID || this.sleepScope.owner) return this.deny();
      this.sleepScope.owner = true;
    }
    if (this.exactHeadCount) {
      if (this.table === "messages" && key === "room_id" && value === ROOM_ID)
        this.countScope.room = true;
      else if (this.table === "messages" && key === "conversation_id" && value === null)
        this.countScope.nullConversation = true;
      else if (this.table === "workouts" && key === "user_id" && value === REVIEW_UID)
        this.countScope.workoutOwner = true;
      else return this.deny();
    }
    this.filters.push((row) => row[key] === value);
    return this;
  }
  is(key, value) {
    return this.eq(key, value);
  }
  neq(key, value) {
    if (
      !this.exactHeadCount ||
      this.table !== "messages" ||
      key !== "user_id" ||
      value !== REVIEW_UID
    )
      return this.deny();
    this.countScope.ownerExcluded = true;
    this.filters.push((row) => row.user_id !== value);
    return this;
  }
  gt(key, value) {
    if (
      !this.exactHeadCount ||
      this.table !== "messages" ||
      key !== "created_at" ||
      typeof value !== "string" ||
      !Number.isFinite(Date.parse(value))
    )
      return this.deny();
    this.filters.push((row) => Date.parse(row.created_at) > Date.parse(value));
    return this;
  }
  sleepBoundary(key, value, lower) {
    const scope = this.sleepScope;
    const field = lower ? "lower" : "upper";
    const column = this.table === "workouts" ? "created_at" : "day";
    const valid =
      typeof value === "string" &&
      (column === "day"
        ? /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
        : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
          Number.isFinite(Date.parse(value)));
    if (!scope || scope[field] !== null || key !== column || !valid) return this.deny();
    scope[field] = value;
    this.filters.push((row) => (lower ? row[key] >= value : row[key] <= value));
    return this;
  }
  trainingBoundary(key, value, lower) {
    const scope = this.trainingScope;
    const field = lower ? "lower" : "upper";
    if (
      !scope ||
      scope[field] !== null ||
      key !== "created_at" ||
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value))
    )
      return this.deny();
    scope[field] = value;
    this.filters.push((row) =>
      lower
        ? Date.parse(row.created_at) >= Date.parse(value)
        : Date.parse(row.created_at) < Date.parse(value),
    );
    return this;
  }
  gte(key, value) {
    if (this.trainingScope) return this.trainingBoundary(key, value, true);
    return this.sleepBoundary(key, value, true);
  }
  lt(key, value) {
    return this.trainingBoundary(key, value, false);
  }
  lte(key, value) {
    if (this.trainingScope) return this.deny();
    return this.sleepBoundary(key, value, false);
  }

  in(key, values) {
    if (this.sleepScope || this.trainingScope || !Array.isArray(values)) return this.deny();
    this.filters.push((row) => values.includes(row[key]));
    return this;
  }
  or() {
    // All relation lists are empty; do not pretend to implement a general PostgREST filter.
    if (this.sleepScope || this.trainingScope || this.rows?.length) return this.deny();
    return this;
  }
  order(key, { ascending = true } = {}) {
    if (this.trainingScope) return this.deny();
    if (this.sleepScope) {
      const expected = this.table === "workouts" ? ["created_at", "id"] : ["day"];
      if (!ascending || expected[this.orders.length] !== key) return this.deny();
    }
    this.orders.push({ key, ascending });
    return this;
  }
  limit(n) {
    if (this.trainingScope) {
      if (n !== 501 || this.trainingScope.size) return this.deny();
      this.trainingScope.size = true;
    }
    if (this.sleepScope) {
      if (this.table !== "health_entries" || n !== 92 || this.sleepScope.size) return this.deny();
      this.sleepScope.size = true;
    }
    this.end = Number.isSafeInteger(n) && n >= 0 ? this.start + n : 0;
    return this;
  }
  range(start, end) {
    if (this.trainingScope) return this.deny();
    if (this.sleepScope) {
      if (this.table !== "workouts" || start !== 0 || end !== 499 || this.sleepScope.size)
        return this.deny();
      this.sleepScope.size = true;
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start)
      return this.deny();
    this.start = start;
    this.end = end + 1;
    return this;
  }
  single() {
    if (this.sleepScope || this.trainingScope) return this.deny();
    this.singular = "single";
    return this;
  }
  maybeSingle() {
    if (this.sleepScope || this.trainingScope) return this.deny();
    this.singular = "maybe";
    return this;
  }
  deny() {
    this.failed = true;
    return this;
  }
  insert() {
    return this.deny();
  }
  update() {
    return this.deny();
  }
  upsert() {
    return this.deny();
  }
  delete() {
    return this.deny();
  }
  then(resolve, reject) {
    if (this.trainingScope) {
      const { owner, exercise, lower, upper, size } = this.trainingScope;
      const duration = Date.parse(upper) - Date.parse(lower);
      if (
        !owner ||
        !exercise ||
        !lower ||
        !upper ||
        !size ||
        duration < 23 * 3600000 ||
        duration > 25 * 3600000
      )
        this.deny();
    }
    if (this.sleepScope) {
      const { owner, lower, upper, size } = this.sleepScope;
      const expectedOrders = this.table === "workouts" ? 2 : 1;
      if (
        !owner ||
        !lower ||
        !upper ||
        !size ||
        this.orders.length !== expectedOrders ||
        lower > upper ||
        Date.parse(upper) - Date.parse(lower) > 91 * 86400000
      )
        this.deny();
    }
    if (this.failed) return Promise.resolve(blocked()).then(resolve, reject);
    const rows = this.rows.filter((row) => this.filters.every((match) => match(row)));
    if (this.exactHeadCount) {
      const scoped =
        this.table === "workouts"
          ? this.countScope.workoutOwner
          : this.countScope.room &&
            this.countScope.nullConversation &&
            this.countScope.ownerExcluded;
      if (!scoped) return Promise.resolve(blocked()).then(resolve, reject);
      return Promise.resolve({
        data: null,
        error: null,
        count: rows.length,
      }).then(resolve, reject);
    }
    rows.sort((a, b) => {
      for (const { key, ascending } of this.orders) {
        const sign = a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0;
        if (sign) return ascending ? sign : -sign;
      }
      return 0;
    });
    const data = copy(rows.slice(this.start, this.end));
    const result = this.singular
      ? data.length === 1 || (this.singular === "maybe" && data.length === 0)
        ? ok(data[0] ?? null)
        : blocked()
      : ok(data);
    return Promise.resolve(result).then(resolve, reject);
  }
  catch(reject) {
    return this.then(undefined, reject);
  }
}

function createReviewDb(day = fixtureDay()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error("Invalid fixture day");
  const rows = fixtureRows(day);
  const sleepRows = sleepFixtureRows(day);
  const emptyRpcs = new Set([
    "get_my_dms",
    "my_groups",
    "club_league",
    "list_marketplace_current_apps",
  ]);
  const names = [
    { user_id: REVIEW_UID, display_name: "Alo Test" },
    { user_id: FRIEND_UID, display_name: "Testkontakt" },
  ];
  const forbidden = async () => blocked();
  const inertChannel = () => {
    const channel = { on: () => channel, subscribe: () => channel };
    return channel;
  };
  return {
    from: (table) =>
      new FixtureQuery(
        Object.prototype.hasOwnProperty.call(rows, table) ? rows[table] : null,
        table,
        Object.hasOwn(sleepRows, table) ? sleepRows[table] : null,
      ),
    rpc: async (name) =>
      emptyRpcs.has(name)
        ? ok([])
        : name === "get_chat_display_names"
          ? ok(copy(names))
          : name === "has_global_role"
            ? ok(false)
            : blocked(),
    channel: inertChannel,
    removeChannel: async () => "ok",
    storage: { from: () => ({ createSignedUrl: forbidden }) },
    auth: {
      // Synthetic identity only; no real authentication, token or network.
      getUser: async () => ok({ user: { id: REVIEW_UID, is_anonymous: false } }),
      getSession: async () =>
        ok({
          session: {
            user: {
              id: REVIEW_UID,
              is_anonymous: false,
              email: "browser-test@example.test",
            },
            access_token: "",
          },
        }),
      refreshSession: forbidden,
      signInWithOAuth: forbidden,
      signInWithPassword: forbidden,
      signUp: forbidden,
      signOut: forbidden,
      exchangeCodeForSession: forbidden,
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe() {} } },
      }),
      startAutoRefresh() {},
      stopAutoRefresh() {},
    },
  };
}

export { REVIEW_UID, FRIEND_UID, ROOM_ID, createReviewDb };
