// Device-free source/JSX/controller checks using only synthetic rows. Not a screenshot test.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const cache = {};
let dimensions = { width: 390, height: 800, fontScale: 1 };
let light = false;
const react = {
  useState(initial) {
    return [typeof initial === "function" ? initial() : initial, () => {}];
  },
  useRef(current) {
    return { current };
  },
  useEffect() {},
  createContext() {
    return {};
  },
  useContext() {
    return { light, sound: true };
  },
  forwardRef(fn) {
    return (props) => fn(props, null);
  },
  Fragment: "Fragment",
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props || {}, children };
  },
};
react.default = react;
react.__esModule = true;
cache.react = react;
cache["react-native"] = {
  ...Object.fromEntries(
    ["View", "Text", "TextInput", "Pressable", "ScrollView"].map((key) => [key, key]),
  ),
  useWindowDimensions: () => dimensions,
  Easing: { bezier: () => (x) => x },
  AccessibilityInfo: { isReduceMotionEnabled: async () => true },
};
cache["react-native-safe-area-context"] = { SafeAreaView: "SafeAreaView" };
cache["expo-linear-gradient"] = { LinearGradient: "LinearGradient" };
cache["react-native-svg"] = {
  __esModule: true,
  default: "Svg",
  G: "G",
  Path: "Path",
  Polyline: "Polyline",
  Circle: "Circle",
};
cache["react-native"].Modal = "Modal";
cache["expo-crypto"] = { randomUUID: () => "test" };
cache["expo-secure-store"] = {};
cache["./MarketBlocks"] = { useLocal: () => [[], () => {}, true] };
cache["./client"] = { db: { from: () => assert.fail("No real transport") } };
function load(name) {
  if (name.endsWith(".ts") || name.endsWith(".js")) name = name.slice(0, -3);
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".ts", ".tsx"]
    .map((ext) => path.join(__dirname, name + ext))
    .find((f) => fs.existsSync(f));
  assert(file, "Missing " + name);
  const api = {};
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  new Function("exports", "require", code)(api, load);
  cache[name] = api;
  return api;
}
function nodes(node, filter) {
  if (Array.isArray(node)) return node.flatMap((item) => nodes(item, filter));
  if (!node || typeof node !== "object") return [];
  return [
    ...(filter(node) ? [node] : []),
    ...nodes(node.children?.length ? node.children : node.props?.children, filter),
  ];
}
const byLabel = (root, label) => nodes(root, (n) => n.props?.accessibilityLabel === label);
const catalog = [
  {
    id: "pushup",
    name: "Push-Ups",
    description: "Liegestütze",
    detection_type: "touch",
    unit: "reps",
  },
  { id: "situp", name: "Sit-Ups", description: "Bauch", detection_type: "touch", unit: "reps" },
  {
    id: "squat",
    name: "Squats",
    description: "Kniebeuge",
    detection_type: "motion_vertical",
    unit: "reps",
  },
  { id: "plank", name: "Plank", description: "Halten", detection_type: "timer", unit: "seconds" },
  { id: "burpee", name: "Burpees", description: "Sprung", detection_type: "combo", unit: "reps" },
  {
    id: "cali_planche_lean",
    name: "Planche Lean",
    description: "Skill",
    detection_type: "timer",
    unit: "seconds",
  },
];
const profile = {
  personal_bests: { pushup: 20, plank: 95, cali_planche_lean: 30 },
  best_count: 10,
};
const history = [
  { exercise_id: "situp", count: 5, created_at: "2026-09-01T10:00:00Z" },
  { exercise_id: "pushup", count: 3, created_at: "2026-07-01T10:00:00Z" },
  { exercise_id: "pushup", count: 10, created_at: "2026-10-01T10:00:00Z" },
  { exercise_id: "cali_planche_lean", count: 30, created_at: "2026-11-01T10:00:00Z" },
];
const ok = (data) => ({ data, error: null });
const failure = { data: null, error: true };
async function verifyNativeExerciseLibrary() {
  const {
    nativeExerciseLibraryData,
    nativeExerciseView,
    toggleNativeExerciseFavorite,
    validExerciseFavorites,
    nativeCaliPath,
  } = load("./native-exercise-library");
  const { nativeExerciseStops } = load("./app-icon-colors");
  const { exerciseTurn } = load("./exercise-tone");
  const { stageVisible } = load("./NativeExerciseLibrary");
  assert(stageVisible(740, 100, 800));
  assert(!stageVisible(741, 100, 800));
  assert(!stageVisible(-41, 100, 800));
  assert(stageVisible(-40, 100, 800));
  const { NativeExerciseLibraryView, readNativeExerciseLibrary } = load("./NativeExerciseLibrary");
  const data = nativeExerciseLibraryData(ok(catalog), ok(profile), ok(history));
  const model = nativeExerciseView(data, "", [], false);
  assert.equal(model.next.id, "pushup");
  assert.equal(model.last.pushup.count, 10);
  assert.equal(model.found.length, 5);
  assert.equal(model.paths.find((p) => p.id === "planche").mastered, 1);
  assert.equal(nativeExerciseView(data, "liegestütze", [], false).found[0].id, "pushup");
  assert(nativeExerciseView(data, "planche", [], false).skills.some((x) => x.pathId === "planche"));
  assert.equal(nativeExerciseView(data, "", ["plank"], true).found[0].id, "plank");
  assert.equal(nativeExerciseView(data, "", ["plank"], true).skills.length, 0);
  assert.equal(nativeExerciseLibraryData(ok(catalog), failure, ok(history)).bests, null);
  assert.equal(nativeExerciseLibraryData(ok(catalog), ok(null), ok(history)).bests, null);
  assert.equal(
    nativeExerciseLibraryData(ok(catalog), ok({ ...profile, best_count: null }), ok(history)).bests
      .pushup,
    20,
  );
  assert.equal(
    nativeExerciseLibraryData(
      ok(catalog),
      ok({ personal_bests: null, best_count: 14 }),
      ok(history),
    ).bests.pushup,
    14,
  );
  assert.equal(nativeExerciseLibraryData(ok(catalog), ok(profile), failure).setsUnavailable, true);
  assert.equal(
    nativeExerciseLibraryData(
      ok(catalog),
      ok(profile),
      ok([{ exercise_id: "pushup", count: 1, created_at: "invalid" }]),
    ).setsUnavailable,
    true,
  );
  assert.throws(() => nativeExerciseLibraryData(failure, ok(profile), ok(history)));
  assert.throws(() =>
    nativeExerciseLibraryData(ok([...catalog, catalog[0]]), ok(profile), ok(history)),
  );
  assert.throws(() =>
    nativeExerciseLibraryData(ok([{ ...catalog[0], id: "__proto__" }]), ok(profile), ok(history)),
  );
  assert(!validExerciseFavorites(["pushup", "pushup"]));
  assert(!validExerciseFavorites(["__proto__"]));
  assert.deepEqual(toggleNativeExerciseFavorite(["pushup"], "situp"), ["situp", "pushup"]);
  assert.deepEqual(toggleNativeExerciseFavorite(["pushup"], "pushup"), []);
  assert.equal(
    toggleNativeExerciseFavorite(
      Array.from({ length: 12 }, (_, i) => "id" + i),
      "x",
    ).length,
    12,
  );
  assert.equal(nativeCaliPath("front_lever"), "front_lever");
  assert.equal(nativeCaliPath("arbitrary"), null);

  const pushes = [];
  const base = {
    data,
    query: "",
    changeQuery: (q) => pushes.push(["search", q]),
    favorites: ["pushup"],
    favoritesReady: true,
    favoritesOnly: false,
    setFavoritesOnly: (v) => pushes.push(["filter", v]),
    toggleFavorite: (id) => pushes.push(["favorite", id]),
    startExercise: (e) => pushes.push(["start", e.id]),
    openPath: (id) => pushes.push(["path", id]),
    retry: () => pushes.push(["retry"]),
  };
  for (const mode of [false, true]) {
    light = mode;
    for (const width of [320, 390, 768, 1024]) {
      dimensions = { width, height: 800, fontScale: 1 };
      const { TrainingTabs } = load("./NativeExerciseLibrary");
      const visits = [];
      const tabs = TrainingTabs({ page: "Übungen", go: (id) => visits.push(id) });
      const routes = nodes(tabs, (n) => n.props?.accessibilityRole === "tab");
      assert.deepEqual(
        routes.map((t) => t.props.accessibilityLabel),
        ["Übersicht", "Programme", "Übungen", "Calisthenics", "Coach"],
      );
      assert.deepEqual(
        routes.map((t) => t.props.accessibilityState.selected),
        [false, false, true, false, false],
      );
      routes.forEach((t) => t.props.onPress());
      assert.deepEqual(visits, ["Training", "Programme", "Calisthenics", "Coach"]);
      assert.equal(TrainingTabs({ page: "Nexus" }), null);
      assert.equal(TrainingTabs({ page: "Übungen", keyboardVisible: true }), null);
      const { Workout } = load("./Workout");
      for (const [id, label] of [
        ["pushup", "Nase"],
        ["squat", "Sensor"],
        ["burpee", "Nase und Sprung"],
        ["plank", "Stoppuhr"],
      ]) {
        const setup = Workout({ uid: "owner", exercise: catalog.find((ex) => ex.id === id) });
        const controls = nodes(setup, (n) => n.type === "Pressable").map((n) => JSON.stringify(n));
        assert(
          controls.some((v) => v.includes(label)),
          label,
        );
        assert(controls.some((v) => v.includes("Manuell")));
        assert(controls.some((v) => v.includes("Training starten")));
      }
      const ui = NativeExerciseLibraryView(base);
      const json = JSON.stringify(ui);
      for (const token of [
        "Übung oder Skill",
        "Weiter mit",
        "Push-Ups",
        "Alle Übungen",
        "Bestwert",
        "20",
        "1:35 min",
        "Zählart: Nase",
        "Calisthenics",
        "Favoriten auf diesem Gerät",
      ])
        assert(json.includes(token), token + " " + width);
      assert.equal(byLabel(ui, "Nur Favoriten").length, 1);
      assert(
        nodes(
          ui,
          (n) =>
            n.props?.accessibilityLabel?.startsWith("Push-Ups starten ·") &&
            n.props.accessibilityLabel.includes("Bestwert 20"),
        ).length === 1,
      );
      const star = byLabel(ui, "Push-Ups als Favorit")[0];
      assert.equal(star.props.accessibilityState.selected, true);
      assert.equal(star.props.style({ pressed: false }).width, 44);
      star.props.onPress();
      nodes(
        ui,
        (n) =>
          n.props?.accessibilityLabel?.startsWith("Weiter mit Push-Ups · Zuletzt") &&
          n.props.onPress,
      )[0].props.onPress();
      byLabel(ui, "Planche öffnen")[0].props.onPress();
      byLabel(ui, "Übungen durchsuchen")[0].props.onChangeText("Planche");
      assert.deepEqual(pushes.splice(0), [
        ["favorite", "pushup"],
        ["start", "pushup"],
        ["path", "planche"],
        ["search", "Planche"],
      ]);
      const colored = nodes(ui, (n) => n.type === "LinearGradient").map((n) =>
        n.props.colors.join(","),
      );
      assert(
        colored.includes(nativeExerciseStops(exerciseTurn("pushup"), light).background.join(",")),
      );
      assert(
        colored.includes(nativeExerciseStops(exerciseTurn("situp"), light).background.join(",")),
      );
      assert.notEqual(
        nativeExerciseStops(exerciseTurn("pushup"), light).ink,
        nativeExerciseStops(exerciseTurn("situp"), light).ink,
      );
      const rowGroups = nodes(
        ui,
        (n) => n.type === "View" && n.props?.style?.alignItems === "stretch",
      );
      if (width < 520)
        assert.deepEqual(
          rowGroups.map(
            (n) =>
              (n.children?.length ? n.children : n.props?.children)
                .flat()
                .filter((x) => x && typeof x === "object").length,
          ),
          [2, 2, 1],
        );
      const filtered = NativeExerciseLibraryView({ ...base, query: "planche" });
      assert(!JSON.stringify(filtered).includes("Weiter mit"));
      assert(JSON.stringify(filtered).includes("Planche Lean"));
      const filterButton = nodes(
        filtered,
        (n) =>
          n.type === "Pressable" &&
          JSON.stringify(n.children?.length ? n.children : n.props?.children).includes(
            "Filter zurücksetzen",
          ),
      )[0];
      filterButton.props.onPress();
      assert.deepEqual(pushes.splice(0), [
        ["search", ""],
        ["filter", false],
      ]);
      const missing = NativeExerciseLibraryView({
        ...base,
        data: nativeExerciseLibraryData(ok(catalog), failure, failure),
      });
      assert(JSON.stringify(missing).includes("Bestwert nicht geladen"));
      assert(!JSON.stringify(missing).includes("Weiter mit"));
      assert(JSON.stringify(missing).includes("Trainingsverlauf nicht vollständig geladen."));
      const empty = NativeExerciseLibraryView({ ...base, favorites: [], favoritesOnly: true });
      assert(JSON.stringify(empty).includes("Noch keine Favoriten markiert"));
      const unready = NativeExerciseLibraryView({ ...base, favoritesReady: false });
      assert.equal(byLabel(unready, "Nur Favoriten")[0].props.disabled, true);
    }
  }
  dimensions = { width: 320, height: 800, fontScale: 1.55 };
  const large = NativeExerciseLibraryView(base);
  assert.equal(
    nodes(large, (n) => n.type === "View" && n.props?.style?.alignItems === "stretch").length,
    5,
  );
  assert(JSON.stringify(large).includes("Weiter mit"));
  const calls = [];
  function client(wait) {
    const results = { exercises: ok(catalog), profiles: ok(profile), workouts: ok(history) };
    return {
      from(table) {
        calls.push(["from", table]);
        const query = {
          select(fields) {
            calls.push([table, "select", fields]);
            return this;
          },
          eq(key, value) {
            calls.push([table, "eq", key, value]);
            return this;
          },
          order(key, options) {
            calls.push([table, "order", key, options]);
            return this;
          },
          limit(n) {
            calls.push([table, "limit", n]);
            return this;
          },
          maybeSingle() {
            calls.push([table, "maybeSingle"]);
            return this;
          },
          then(resolve) {
            return wait.then(() => results[table]).then(resolve);
          },
        };
        return query;
      },
    };
  }
  const review = load("./emulator-review-db");
  const fixture = await readNativeExerciseLibrary(
    review.createReviewDb("2027-01-01"),
    review.REVIEW_UID,
    () => true,
  );
  const fixtureView = nativeExerciseView(fixture, "", [], false);
  assert.equal(fixtureView.next.id, "pushup");
  assert.equal(fixtureView.last.pushup.count, 10);
  assert.equal(fixture.bests.pushup, 20);
  assert.equal(fixtureView.found.length, 5);
  const owner = "synthetic-owner";
  const read = await readNativeExerciseLibrary(client(Promise.resolve()), owner, () => true);
  assert.deepEqual(read, data);
  assert(calls.some((x) => JSON.stringify(x) === JSON.stringify(["profiles", "eq", "id", owner])));
  assert(
    calls.some((x) => JSON.stringify(x) === JSON.stringify(["workouts", "eq", "user_id", owner])),
  );
  assert(calls.some((x) => JSON.stringify(x) === JSON.stringify(["workouts", "limit", 60])));
  calls.length = 0;
  assert.equal(
    await readNativeExerciseLibrary(client(Promise.resolve()), owner, () => false),
    null,
  );
  assert.equal(calls.length, 0);
  let live = true,
    release;
  const wait = new Promise((resolve) => (release = resolve));
  const stale = readNativeExerciseLibrary(client(wait), owner, () => live);
  await Promise.resolve();
  live = false;
  release();
  assert.equal(await stale, null);
  const shell = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert(shell.includes('page === "Übungen" && (') && shell.includes("<NativeExerciseLibrary"));
  assert(
    shell.includes('routeNow.current === "Übungen"') && shell.includes('go("Calisthenics", path)'),
  );
  assert(/page !== "Nexus"\s*&&\s*page !== "Übungen"/.test(shell));
  // Actual result component with synthetic device adapter: opening and cancelling
  // its consent dialog can never request permissions or write a record.
  const RN = cache["react-native"];
  const mockDb = cache["./client"].db;
  const previous = { ...RN };
  const existingAuth = mockDb.auth;
  const alerts = [];
  const requests = [];
  const exports = [];
  let identity = "owner";
  let guest = false;
  let granted = true;
  try {
    RN.Platform = { OS: "android", Version: 34 };
    RN.AppState = { currentState: "active" };
    RN.Alert = { alert: (...args) => alerts.push(args) };
    RN.PermissionsAndroid = {
      request: async (permission) => {
        requests.push(permission);
        return granted ? "granted" : "denied";
      },
      check: async () => granted,
    };
    RN.NativeModules = {
      AloWorkoutHealthExport: {
        exportWorkout: async (...args) => {
          exports.push(args);
          return true;
        },
      },
    };
    mockDb.auth = {
      getSession: async () => ({
        data: { session: { user: { id: identity, is_anonymous: guest } } },
        error: null,
      }),
    };
    const { NativeWorkoutHealthExport } = load("./NativeWorkoutHealthExport");
    const { createWorkoutSession, startWorkoutSet, finishWorkoutSet } = load("./workout-session");
    const { beginNativeWorkoutInterval, trackNativeWorkoutInterval } = load(
      "./native-workout-interval",
    );
    const t = Date.now() - 15000;
    const id = "97a531bf-7711-4c7a-9bfe-09f5bfc9e850";
    const started = beginNativeWorkoutInterval(
      startWorkoutSet(
        createWorkoutSession({ sets: 1, reps: 2, restSeconds: 30, title: "Test" }, t, id),
        t,
      ),
      t,
    );
    const completed = trackNativeWorkoutInterval(
      started,
      finishWorkoutSet({ ...started, currentReps: 2 }, t + 4000),
      t + 4000,
    );
    assert.equal(NativeWorkoutHealthExport({ uid: "owner", session: started }), null);
    assert.equal(
      NativeWorkoutHealthExport({ uid: "owner", session: { ...completed, nativeInterval: null } }),
      null,
    );
    const flush = () => new Promise((resolve) => setImmediate(resolve));
    const findExport = (disabled = false) =>
      byLabel(
        NativeWorkoutHealthExport({ uid: "owner", session: completed, disabled }),
        "In Health Connect exportieren",
      )[0];
    assert(findExport(true).props.disabled);
    const first = findExport();
    first.props.onPress();
    first.props.onPress();
    assert.equal(alerts.length, 1, "one active prompt");
    assert.deepEqual(requests, []);
    assert.deepEqual(exports, []);
    alerts.pop()[2][0].onPress();
    await flush();
    assert.deepEqual(requests, []);
    assert.deepEqual(exports, []);
    guest = true;
    findExport().props.onPress();
    alerts.pop()[2][1].onPress();
    await flush();
    assert.deepEqual(requests, []);
    assert.deepEqual(exports, []);
    guest = false;
    identity = "other-owner";
    findExport().props.onPress();
    alerts.pop()[2][1].onPress();
    await flush();
    assert.deepEqual(requests, []);
    assert.deepEqual(exports, []);
    identity = "owner";
    granted = false;
    findExport().props.onPress();
    alerts.pop()[2][1].onPress();
    await flush();
    assert.deepEqual(requests, ["android.permission.health.WRITE_EXERCISE"]);
    assert.deepEqual(exports, []);
    granted = true;
    for (const width of [320, 390, 768]) {
      dimensions = { width, height: 800, fontScale: 1 };
      for (const mode of [false, true]) {
        light = mode;
        const button = findExport();
        assert.equal(button.props.style({ pressed: false }).minHeight, 48);
        button.props.onPress();
        alerts.pop()[2][1].onPress();
        await flush();
      }
    }
    assert.equal(exports.length, 6);
    assert(
      exports.every(
        (args) =>
          JSON.stringify(args) ===
          JSON.stringify([
            id,
            t,
            t + 4000,
            -new Date(t).getTimezoneOffset(),
            -new Date(t + 4000).getTimezoneOffset(),
          ]),
      ),
    );
    RN.Platform = { OS: "android", Version: 33 };
    assert.equal(NativeWorkoutHealthExport({ uid: "owner", session: completed }), null);
  } finally {
    for (const key of ["Platform", "AppState", "Alert", "PermissionsAndroid", "NativeModules"]) {
      if (key in previous) RN[key] = previous[key];
      else delete RN[key];
    }
    if (existingAuth) mockDb.auth = existingAuth;
    else delete mockDb.auth;
  }
  console.log(
    "Actual workout export UI: disabled or missing interval, one prompt, cancel, guest, account, permission, 320/390/768 both themes passed",
  );
  console.log(
    "Native exercise source, account read/lease, shared search, bests/history, favorites, path navigation, actual JSX 320/390/768/1024 dark/light and large text passed",
  );
}
module.exports = verifyNativeExerciseLibrary;
if (require.main === module)
  verifyNativeExerciseLibrary().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
