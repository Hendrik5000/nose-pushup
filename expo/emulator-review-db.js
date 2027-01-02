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

class FixtureQuery {
  constructor(rows, table) {
    this.rows = rows;
    this.table = table;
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
  in(key, values) {
    if (!Array.isArray(values)) return this.deny();
    this.filters.push((row) => values.includes(row[key]));
    return this;
  }
  or() {
    // All relation lists are empty; do not pretend to implement a general PostgREST filter.
    if (this.rows?.length) return this.deny();
    return this;
  }
  order(key, { ascending = true } = {}) {
    this.orders.push({ key, ascending });
    return this;
  }
  limit(n) {
    this.end = Number.isSafeInteger(n) && n >= 0 ? this.start + n : 0;
    return this;
  }
  range(start, end) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start)
      return this.deny();
    this.start = start;
    this.end = end + 1;
    return this;
  }
  single() {
    this.singular = "single";
    return this;
  }
  maybeSingle() {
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
      return Promise.resolve({ data: null, error: null, count: rows.length }).then(resolve, reject);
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
            user: { id: REVIEW_UID, is_anonymous: false, email: "browser-test@example.test" },
            access_token: "",
          },
        }),
      refreshSession: forbidden,
      signInWithOAuth: forbidden,
      signInWithPassword: forbidden,
      signUp: forbidden,
      signOut: forbidden,
      exchangeCodeForSession: forbidden,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      startAutoRefresh() {},
      stopAutoRefresh() {},
    },
  };
}

export { REVIEW_UID, FRIEND_UID, ROOM_ID, createReviewDb };
