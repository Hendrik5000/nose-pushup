const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");

const uid = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
let profile = { id: uid, daily_goal: 20, best_count: 30, personal_bests: {}, current_streak: 2 };
const exercise = {
  id: "pushup",
  name: "Liegestütze",
  description: null,
  unit: "reps",
  detection_type: "touch",
};
const at = new Date();
const row = { user_id: uid, exercise_id: "pushup", count: 12, created_at: at.toISOString() };
const workouts = [
  row,
  { ...row, exercise_id: "plank", count: 90 },
  { ...row, user_id: other, count: 777 },
];
let current = true,
  user = uid,
  writes = 0,
  queries = [],
  failWorkouts = false;
function query(table) {
  const filters = [],
    dateRange = [];
  let patch;
  const q = {
    select() {
      return q;
    },
    eq(key, value) {
      filters.push([key, value]);
      return q;
    },
    gte(key, value) {
      dateRange.push([key, value]);
      return q;
    },
    lt(key, value) {
      dateRange.push([key, value]);
      return q;
    },
    update(value) {
      patch = value;
      return q;
    },
    async limit(limit) {
      queries.push({ table, filters, dateRange, limit });
      assert.equal(table, "workouts");
      assert.deepEqual(filters, [
        ["user_id", uid],
        ["exercise_id", "pushup"],
      ]);
      assert.equal(limit, 501);
      assert.equal(dateRange.length, 2);
      return failWorkouts
        ? { error: true, data: null }
        : { data: workouts.filter((r) => filters.every(([k, v]) => r[k] === v)) };
    },
    async maybeSingle() {
      queries.push({ table, filters, patch });
      if (table === "exercises") {
        assert.deepEqual(filters, [["id", "pushup"]]);
        return { data: { ...exercise } };
      }
      assert.equal(table, "profiles");
      assert.equal(filters[0][1], uid);
      if (patch) {
        writes++;
        assert.deepEqual(Object.keys(patch), ["daily_goal"]);
        if (filters[1]?.[1] !== profile.daily_goal) return { data: null };
        profile = { ...profile, ...patch };
      }
      return { data: { ...profile } };
    },
  };
  return q;
}
const db = { auth: { getUser: async () => ({ data: { user: { id: user } } }) }, from: query };
let states = [],
  refs = [],
  effects = [],
  si = 0,
  ri = 0,
  ei = 0,
  pending = [],
  light = false,
  width = 390;
const react = {
  __esModule: true,
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props || {}, children };
  },
  useState(init) {
    const i = si++;
    if (!(i in states)) states[i] = typeof init === "function" ? init() : init;
    return [
      states[i],
      (v) => {
        states[i] = typeof v === "function" ? v(states[i]) : v;
      },
    ];
  },
  useRef(init) {
    const i = ri++;
    return refs[i] ?? (refs[i] = { current: init });
  },
  useEffect(fn, deps) {
    const i = ei++,
      old = effects[i];
    if (!old || !deps.every((d, j) => Object.is(d, old.deps[j])))
      pending.push(() => {
        old?.stop?.();
        effects[i] = { deps, stop: fn() };
      });
  },
};
react.default = react;
const cache = {
  react,
  "react-native": { TextInput: "TextInput", useWindowDimensions: () => ({ width, fontScale: 1 }) },
  "./Theme": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    LinearGradient: "Gradient",
    useTheme: () => ({ light }),
  },
  "./Art": { MiraMark: "MiraMark" },
  "./Figure": { Figure: "Figure" },
  "./Workout": { Workout: "Workout" },
  "./Sections": { Daily: "Daily" },
  "./client": { db },
};
function load(name) {
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const base = name.replace(/\.(js|ts)$/, "");
  const file = [".js", ".ts"].map((e) => path.join(__dirname, base + e)).find(fs.existsSync);
  assert(file, name);
  const out = {};
  cache[name] = out;
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    filename: file,
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  new Function("exports", "require", code)(out, load);
  return out;
}
function nodes(node, p) {
  if (Array.isArray(node)) return node.flatMap((n) => nodes(n, p));
  if (!node || typeof node !== "object") return [];
  return [...(p(node) ? [node] : []), ...nodes(node.children, p)];
}
const wait = () => new Promise((r) => setImmediate(r));
async function run() {
  const {
    readNativeTrainingOverview,
    saveNativeTrainingGoal,
    trainingOverviewData,
    parseTrainingGoal,
    stepTrainingGoal,
  } = load("./native-training-overview");
  const active = () => current;
  assert.equal(parseTrainingGoal("42"), 42);
  assert.equal(parseTrainingGoal("501"), null);
  assert.equal(stepTrainingGoal(42, 1), 45);
  const read = await readNativeTrainingOverview(db, uid, active, at);
  assert.equal(read.status, "ready");
  assert.equal(read.value.done, 12);
  assert.equal(read.value.plan.headline, "8 Wiederholungen bis zum Tagesziel");
  assert.deepEqual(read.value.exercise, exercise);
  assert.equal(
    trainingOverviewData(uid, profile, [{ ...row, user_id: other }], exercise, at),
    null,
  );
  assert.equal(trainingOverviewData(uid, profile, Array(501).fill(row), exercise, at), null);
  assert.equal(trainingOverviewData(uid, { ...profile, id: other }, [row], exercise, at), null);
  assert.equal(
    trainingOverviewData(uid, profile, [row], { ...exercise, id: "other" }, at).exercise,
    null,
  );
  user = other;
  const prior = queries.length;
  assert.equal((await readNativeTrainingOverview(db, uid, active, at)).status, "unavailable");
  assert.equal(queries.length, prior);
  user = uid;
  failWorkouts = true;
  assert.equal((await readNativeTrainingOverview(db, uid, active, at)).status, "unavailable");
  failWorkouts = false;
  assert.equal((await saveNativeTrainingGoal(db, uid, active, 20, 501)).status, "invalid");
  assert.equal(writes, 0);
  assert.equal((await saveNativeTrainingGoal(db, uid, active, 20, 25)).status, "saved");
  assert.equal(profile.daily_goal, 25);
  assert.equal((await saveNativeTrainingGoal(db, uid, active, 20, 30)).status, "conflict");
  assert.equal(profile.daily_goal, 25);
  user = other;
  assert.equal((await saveNativeTrainingGoal(db, uid, active, 25, 30)).status, "unavailable");
  user = uid;
  const { NativeTrainingOverview, NativeTrainingOverviewHeader } = load("./NativeTrainingOverview");
  for (const w of [320, 390, 768])
    for (light of [true, false]) {
      width = w;
      states = [];
      refs = [];
      effects.forEach((e) => e?.stop?.());
      effects = [];
      current = true;
      profile = { ...profile, daily_goal: 20 };
      let route,
        saves = 0;
      const props = {
        uid,
        account: { owner: uid, current: active },
        current: active,
        refresh: 0,
        go: (p) => (route = p),
        history: [{ exercises: { name: "Push-Ups" }, count: 12, created_at: at.toISOString() }],
        onSaved: () => saves++,
        reloadHistory: () => {},
      };
      function render() {
        si = ri = ei = 0;
        pending = [];
        const tree = NativeTrainingOverview(props);
        pending.forEach((fn) => fn());
        return tree;
      }
      function label(name) {
        const match = nodes(render(), (n) => n.props?.accessibilityLabel === name);
        assert.equal(match.length, 1, name);
        return match[0];
      }
      function press(name) {
        const b = label(name);
        assert(!b.props.disabled, name);
        b.props.onPress();
      }
      render();
      await wait();
      let tree = render();
      assert(JSON.stringify(tree).includes("8 Wiederholungen bis zum Tagesziel"));
      assert.deepEqual(label("12 von 20 Liegestützen heute").props.accessibilityValue, {
        min: 0,
        max: 20,
        now: 12,
      });
      assert(label("Kamera").props.disabled);
      assert.equal(nodes(tree, (n) => n.type === "Daily").length, 1);
      assert(!JSON.stringify(tree).includes("Push-Ups"));
      press("Trainingsverlauf");
      assert(JSON.stringify(render()).includes("Push-Ups"));
      press("Coach");
      assert.equal(route, "Coach");
      press("Manuell");
      press("Training starten");
      let work = nodes(render(), (n) => n.type === "Workout")[0];
      assert.equal(work.props.exercise.id, "pushup");
      assert.equal(work.props.initialPlan.mode, "manual");
      assert.equal(work.props.initialPlan.sets, 2);
      work.props.close();
      render();
      press("Tagesziel ändern");
      label("Liegestütze pro Tag").props.onChangeText("25");
      render();
      press("Speichern");
      await wait();
      render();
      await wait();
      assert.equal(profile.daily_goal, 25);
      assert.equal(saves, 1);
      assert(JSON.stringify(render()).includes("13 Wiederholungen bis zum Tagesziel"));
      const stale = label("Coach");
      route = "unchanged";
      current = false;
      stale.props.onPress();
      assert.equal(route, "unchanged");
      assert.equal(render(), null);
      const hdr = NativeTrainingOverviewHeader({ home: () => {}, mira: () => {} });
      assert.equal(
        nodes(hdr, (n) => n.props?.accessibilityLabel === "Zur Alo-Startseite").length,
        1,
      );
      assert(JSON.stringify(hdr).includes("Dein Tag und dein Gym"));
    }
  effects.forEach((e) => e?.stop?.());
  console.log(
    "Native Training overview: actual scoped goal/rows, CAS edit, 320/390/768 both themes, real workout launch, history and navigation",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
