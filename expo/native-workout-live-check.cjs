const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const { stripTypeScriptTypes } = require("node:module");

const TIME = 1700000000000;
let time = TIME,
  slots = [],
  cursor = 0,
  pending = [],
  appListener = null;
const react = {
  useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = { value: typeof initial === "function" ? initial() : initial };
    return [
      slots[i].value,
      (value) => {
        slots[i].value = typeof value === "function" ? value(slots[i].value) : value;
      },
    ];
  },
  useRef(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = { current: initial };
    return slots[i];
  },
  useEffect(effect, deps) {
    const i = cursor++;
    const old = slots[i];
    if (!old || deps.some((d, j) => !Object.is(d, old.deps[j]))) {
      pending.push(() => {
        old?.cleanup?.();
        slots[i] = { deps, cleanup: effect() };
      });
    }
  },
  createElement(type, props, ...children) {
    return { type, props: props || {}, children };
  },
  Fragment: "Fragment",
};
react.default = react;
react.__esModule = true;
const posts = [],
  cancels = [],
  intents = [];
let permission,
  promoted = "promoted";
const native = {
  Platform: { OS: "android", Version: 36 },
  Modal: "Modal",
  Alert: {
    alert() {
      throw Error("Unexpected workout alert");
    },
  },
  DeviceEventEmitter: {},
  AppState: {
    currentState: "active",
    addEventListener(_name, listener) {
      appListener = listener;
      return {
        remove() {
          if (appListener === listener) appListener = null;
        },
      };
    },
  },
  PermissionsAndroid: {
    RESULTS: { GRANTED: "granted" },
    request: () => permission,
  },
  NativeModules: {
    AloLiveTimer: {
      showCountdown: async (id, deadline) => {
        posts.push([id, deadline]);
        return "posted";
      },
      cancelCountdown: async (id) => {
        cancels.push(id);
        return true;
      },
      getLiveUpdateStatus: async () => promoted,
    },
  },
};
let token = 0;
const cache = {
  react,
  "react-native": native,
  "expo-crypto": { randomUUID: () => "synthetic-token-" + ++token },
  "./Theme": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    TextInput: "TextInput",
    ScrollView: "ScrollView",
    SafeAreaView: "SafeAreaView",
  },
  "react-native-svg": { __esModule: true, default: "Svg", Circle: "Circle" },
  "expo-secure-store": {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
  "./client": {},
  "./native-counting": {
    countingMode: () => "manual",
    beginCounting: (session, mode) => ({ ...session, mode }),
  },
  "./exercises": {},
  "./Figure": { Figure: "Figure" },
  "./rest-timer": { formatRest: String },
  "./NativeWorkoutHealthExport": { NativeWorkoutHealthExport: "NativeWorkoutHealthExport" },
};
function load(name) {
  if (cache[name]) return cache[name];
  const file = [".js", ".ts"].map((ext) => path.join(__dirname, name + ext)).find(fs.existsSync);
  assert(file, name);
  const api = {};
  const raw = fs.readFileSync(file, "utf8");
  const source = file.endsWith(".ts") ? stripTypeScriptTypes(raw) : raw;
  const { code } = transformSync(source, {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  });
  new Function("exports", "require", code)(api, load);
  return (cache[name] = api);
}
function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (!node || typeof node !== "object") return [];
  return [node, ...flatten(node.children)];
}
function view(Component, props) {
  cursor = 0;
  pending = [];
  const nodes = flatten(Component(props));
  pending.forEach((effect) => effect());
  return nodes;
}
function press(nodes, label) {
  const button = nodes.find((x) => x.props.accessibilityLabel === label);
  assert(button, label);
  return button.props.onPress();
}

async function test() {
  const {
    createWorkoutSession,
    startWorkoutSet,
    finishWorkoutSet,
    recordWorkoutRep,
    summarizeWorkout,
  } = load("./workout-session");
  const { nativeLiveRestKey, pauseWorkoutForBackground } = load("./native-workout-live-rest");
  let session = createWorkoutSession(
    { sets: 2, reps: 1, restSeconds: 60, title: null },
    TIME,
    "only-demo",
  );
  session = recordWorkoutRep(startWorkoutSet(session, TIME));
  const rest = finishWorkoutSet(session, TIME + 1000);
  const background = TIME + 2000;
  const key = nativeLiveRestKey(rest, background);
  assert.equal(key, "only-demo:2");
  assert.equal(pauseWorkoutForBackground(rest, background, null).phase, "paused");
  assert.equal(pauseWorkoutForBackground(rest, background, "another:2").phase, "paused");
  assert.equal(pauseWorkoutForBackground(session, background, key).phase, "paused");
  assert.equal(pauseWorkoutForBackground(rest, rest.restEndsAt, key).phase, "paused");
  assert.equal(nativeLiveRestKey({ ...rest, restEndsAt: background + 600001 }, background), null);
  const kept = pauseWorkoutForBackground(rest, background, key);
  assert.equal(kept.phase, "rest");
  assert.equal(kept.restEndsAt, rest.restEndsAt);
  assert.equal(kept.startedAt, null);
  assert.deepEqual(kept.setReps, [1]);
  assert.equal(summarizeWorkout(kept, background + 120000).actualDurationMs, 2000);
  const twice = pauseWorkoutForBackground(kept, background + 1000, key);
  assert.equal(twice.elapsedBeforePauseMs, 2000);
  const next = startWorkoutSet(kept, background + 120000);
  assert.equal(next.startedAt, background + 120000);
  assert.equal(next.restEndsAt, null);
  assert.equal(summarizeWorkout(next, background + 121000).actualDurationMs, 3000);

  const actual = fs.readFileSync(path.join(__dirname, "Workout.js"), "utf8");
  assert.match(actual, /nativeLiveRestKey\(session, now\)/);
  assert.match(
    actual,
    /<NativeLiveRestTimer\s+key=\{key \+ ":" \+ liveRestKey\}\s+deadline=\{session.restEndsAt\}/,
  );
  assert.match(
    actual,
    /pauseWorkoutForBackground\(\s*s,\s*wall,\s*liveRest.current\?\.ownerKey === key \? liveRest.current.restKey : null/,
  );

  const { NativeLiveRestTimer } = load("./NativeLiveRestTimer");
  const props = { deadline: TIME + 120000, onLiveIntent: (enabled) => intents.push(enabled) };
  const screen = () => view(NativeLiveRestTimer, props);
  let resolvePermission;
  permission = new Promise((resolve) => {
    resolvePermission = resolve;
  });
  let timer = screen();
  assert.equal(posts.length, 0);
  assert.deepEqual(intents, []);
  const starting = press(timer, "Timer auf Sperrbildschirm anzeigen");
  assert.deepEqual(intents, [true], "before the permission modal can background Alo");
  assert.equal(posts.length, 0);
  resolvePermission("granted");
  await starting;
  timer = screen();
  assert.equal(posts.length, 1);
  assert.deepEqual(intents, [true]);
  await press(timer, "Live-Timer ausblenden");
  assert.deepEqual(intents, [true, false]);
  assert(cancels.includes(posts[0][0]));

  permission = Promise.resolve("denied");
  timer = screen();
  await press(timer, "Timer auf Sperrbildschirm anzeigen");
  assert.deepEqual(intents.slice(-2), [true, false]);
  assert.equal(posts.length, 1);

  permission = Promise.resolve("granted");
  timer = screen();
  await press(timer, "Timer auf Sperrbildschirm anzeigen");
  timer = screen();
  assert.equal(posts.length, 2);
  assert.equal(intents.at(-1), true);
  promoted = "not-posted";
  assert(appListener);
  appListener("active");
  await Promise.resolve();
  await Promise.resolve();
  timer = screen();
  assert.equal(intents.at(-1), false);
  assert.equal(posts.length, 2, "dismissal does not repost");
  assert(timer.some((node) => node.props.accessibilityLabel === "Timer erneut anzeigen"));
  slots.forEach((s) => s?.cleanup?.());
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(intents.at(-1), false);
  assert(cancels.includes(posts[1][0]));

  // Drive the real standard Workout screen with a manual exercise, no database
  // or sensors: the live control must exist and its explicit intent must survive lock.
  slots = [];
  appListener = null;
  time = TIME;
  const { Workout } = load("./Workout");
  const workoutScreen = () =>
    view(Workout, {
      uid: "synthetic-owner",
      exercise: { id: "synthetic-exercise", name: "Synthetic Exercise", unit: "reps" },
      initialPlan: { sets: 2, reps: 1, rest: 60 },
      close() {},
      saved() {},
    });
  const workoutButton = (nodes, label) => {
    const button = nodes.find((x) => x.props.title === label && x.props.onPress);
    assert(button, label);
    assert(!button.props.disabled, label);
    return button.props.onPress();
  };
  const workoutLive = (nodes) => nodes.find((x) => x.type === NativeLiveRestTimer);
  workoutScreen();
  await Promise.resolve();
  await Promise.resolve();
  let workout = workoutScreen();
  assert.equal(workoutLive(workout), undefined);
  workoutButton(workout, "Training starten");
  workout = workoutScreen();
  assert.equal(workoutLive(workout), undefined);
  press(workout, "Manuell · Zähler 0");
  workout = workoutScreen();
  time += 1000;
  workoutButton(workout, "Satz abschließen");
  workout = workoutScreen();
  const live = workoutLive(workout);
  assert(live, "standard exercise rest must expose a live timer");
  assert.equal(live.props.deadline, TIME + 61000);
  live.props.onLiveIntent(true);
  assert(appListener);
  time += 1000;
  appListener("background");
  workout = workoutScreen();
  assert.equal(workoutLive(workout)?.props.deadline, TIME + 61000);
  assert.equal(slots[2].value.startedAt, null);
  assert.equal(slots[2].value.phase, "rest");
  time += 1000;
  workoutButton(workout, "Nächster Satz");
  workout = workoutScreen();
  assert.equal(workoutLive(workout), undefined);
  appListener("background");
  workoutScreen();
  assert.equal(slots[2].value.phase, "paused", "active sets still pause on lock");
}
const realNow = Date.now;
Date.now = () => time;
test()
  .then(() => console.log("native workout rest live intent and background lifecycle passed"))
  .finally(() => {
    slots.forEach((s) => s?.cleanup?.());
    Date.now = realNow;
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
