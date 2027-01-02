const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");

async function checkNativeAlarm() {
  let slots = [],
    cursor = 0,
    pending = [],
    light = false,
    dimensions = { width: 390, height: 800, fontScale: 1 };
  const hooks = {
    createContext: () => ({}),
    useContext: () => ({ light, sound: true, haptic: false }),
    forwardRef: (fn) => (props) => fn(props, null),
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { value: typeof initial === "function" ? initial() : initial };
      return [
        slots[i].value,
        (next) => {
          slots[i].value = typeof next === "function" ? next(slots[i].value) : next;
        },
      ];
    },
    useRef(current) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current };
      return slots[i];
    },
    useEffect(effect, deps) {
      const i = cursor++,
        old = slots[i];
      if (!old || !deps || deps.some((d, j) => !Object.is(d, old.deps?.[j]))) {
        pending.push(() => {
          old?.cleanup?.();
          slots[i] = { deps, cleanup: effect() };
        });
      }
    },
    createElement(type, props, ...children) {
      return typeof type === "function"
        ? type({ ...props, children })
        : { type, props: props || {}, children };
    },
  };
  hooks.default = hooks;
  hooks.__esModule = true;
  const calls = [],
    alerts = [],
    storage = new Map(),
    writes = [];
  const rn = {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    TextInput: "TextInput",
    ScrollView: "ScrollView",
    AppState: { currentState: "active" },
    Platform: { OS: "android", Version: 34 },
    Alert: { alert: (...args) => alerts.push(args) },
    PanResponder: { create: (config) => ({ panHandlers: config }) },
    NativeModules: {
      AloSystemAlarm: {
        openAlarmDraft: async (...args) => {
          calls.push(["draft", ...args]);
          return true;
        },
        openAlarmList: async () => {
          calls.push(["list"]);
          return true;
        },
      },
    },
    useWindowDimensions: () => dimensions,
  };
  const cache = {
    react: hooks,
    "react-native": rn,
    "react-native-svg": { __esModule: true, default: "Svg", Path: "Path" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-linear-gradient": { LinearGradient: "LinearGradient" },
    "expo-secure-store": {
      getItemAsync: async (key) => storage.get(key) ?? null,
      setItemAsync: async (key, value) => {
        storage.set(key, value);
        writes.push([key, value]);
      },
    },
  };
  function load(name) {
    if (name.startsWith("./") && /\.(?:ts|js)$/.test(name)) name = name.slice(0, -3);
    if (cache[name]) return cache[name];
    if (name.startsWith("lucide-react-native/")) return "Icon";
    const file = [".js", ".tsx", ".ts"]
      .map((ext) => path.join(__dirname, name + ext))
      .find((p) => fs.existsSync(p));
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
    return (cache[name] = api);
  }
  function find(node, label) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const result = find(child, label);
        if (result) return result;
      }
    } else if (node && typeof node === "object") {
      if (node.props?.accessibilityLabel === label || node.props?.testID === label) return node;
      return find(node.children?.length ? node.children : node.props?.children, label);
    }
    return null;
  }
  function render(Component, props) {
    cursor = 0;
    pending = [];
    const node = Component(props);
    pending.forEach((effect) => effect());
    return node;
  }
  function unmount() {
    slots.forEach((slot) => slot?.cleanup?.());
    slots = [];
  }
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const web = fs.readFileSync(path.join(__dirname, "../src/lib/alarm.ts"), "utf8");
  const shared = fs.readFileSync(path.join(__dirname, "alarm-time.ts"), "utf8");
  for (const source of [
    web.slice(web.indexOf("export function isValidAlarmTime"), web.indexOf("function storageKey(")),
    web.slice(web.indexOf("export function untilAlarm(")),
  ])
    assert(shared.includes(source), "Web alarm math has drifted");
  const math = load("./native-alarm");
  const { getNextAlarmDate, bedtimeFor, alarmSky } = load("./alarm-time");
  const every = math.DEFAULT_NATIVE_ALARM;
  assert.deepEqual(math.systemAlarmPayload(every), {
    hour: 7,
    minute: 0,
    days: [2, 3, 4, 5, 6, 7, 1],
  });
  assert.deepEqual(math.systemAlarmPayload({ time: "23:59", days: [0] }), {
    hour: 23,
    minute: 59,
    days: [1],
  });
  for (const invalid of [
    { time: "25:00", days: [1] },
    { time: "07:00", days: [] },
    { time: "07:00", days: [0, 0] },
    { time: "07:00", days: [8] },
    { time: "07:00", days: ["1"] },
    { ...every, owner: "private" },
  ])
    assert.equal(math.systemAlarmPayload(invalid), null);
  assert.equal(math.changeAlarmClock({ time: "23:59", days: [1] }, 0, 1).time, "00:59");
  assert.equal(math.changeAlarmClock({ time: "00:00", days: [1] }, 1, -1).time, "00:59");
  assert.equal(math.changeAlarmClock({ time: "23:59", days: [1] }, 0, 3).time, "02:59");
  assert.equal(math.changeAlarmClock({ time: "00:00", days: [1] }, 1, -3).time, "00:57");
  assert.equal(math.changeAlarmClock({ time: "00:00", days: [1] }, 1, 13).time, "00:00");
  assert.equal(math.alarmWheelDelta(0, -96), 2);
  assert.equal(math.alarmWheelDelta(1, 96), -2);
  assert.equal(math.alarmWheelDelta(90, -100), 0);
  assert.equal(math.alarmWheelDelta(0, 5), 0);
  assert.equal(math.alarmWheelDelta(0, -10000), 12);
  assert.equal(math.alarmWheelDelta(0, -96, 2), 1);
  assert.equal(bedtimeFor("06:45"), "22:45");
  assert.equal(alarmSky("00:00").light, "night");
  const t = new Date(2027, 0, 2, 7, 1);
  const next = getNextAlarmDate("07:00", t, [1]);
  assert.equal(next.getDay(), 1);
  assert.equal(next.getHours(), 7);
  const { NativeAlarmView, NativeAlarm } = load("./NativeAlarm");
  for (const theme of [false, true]) {
    light = theme;
    for (const w of [320, 390, 768]) {
      dimensions = { width: w, height: 800, fontScale: 1 };
      const events = [];
      unmount();
      const tree = render(NativeAlarmView, {
        draft: every,
        saved: null,
        ready: true,
        busy: false,
        supported: false,
        now: t,
        status: "",
        onStep: (...a) => events.push(["step", ...a]),
        onDay: (d) => events.push(["day", d]),
        onDays: (d) => events.push(["days", d]),
        onSave: () => events.push(["save"]),
        onDiscard: () => events.push(["discard"]),
        onConfirm: () => events.push(["confirm"]),
        onManage: () => {},
      });
      assert.equal(find(tree, "Stunde").props.accessibilityValue.now, 7);
      find(tree, "Stunde weiter").props.onPress();
      const wheel = find(tree, "alarm-wheel-Stunde").props;
      const swipe = { dx: 0, dy: -96, numberActiveTouches: 1 };
      assert(wheel.onMoveShouldSetPanResponderCapture(null, swipe));
      assert(!wheel.onMoveShouldSetPanResponderCapture(null, { ...swipe, numberActiveTouches: 2 }));
      wheel.onPanResponderGrant(null, swipe);
      wheel.onPanResponderRelease(null, swipe);
      wheel.onPanResponderGrant(null, swipe);
      wheel.onPanResponderMove(null, { ...swipe, numberActiveTouches: 2 });
      wheel.onPanResponderRelease(null, swipe);
      wheel.onPanResponderGrant(null, swipe);
      wheel.onPanResponderTerminate();
      wheel.onPanResponderRelease(null, swipe);
      find(tree, "Sonntag").props.onPress();
      find(tree, "Wochenende").props.onPress();
      assert.deepEqual(events, [
        ["step", 0, 1],
        ["step", 0, 2],
        ["day", 0],
        ["days", [6, 0]],
      ]);
      assert(find(tree, "Wecker in Android erstellen").props.disabled);
      assert(find(tree, "Android-Wecker verwalten").props.disabled);
      assert(!JSON.stringify(tree).includes("Wecker ist ein"));
    }
  }
  unmount();
  light = false;
  dimensions = { width: 390, height: 800, fontScale: 1 };
  let active = true;
  const props = {
    uid: "synthetic-user",
    account: { owner: "synthetic-user", epoch: 2, current: () => active },
  };
  try {
    let tree = render(NativeAlarm, props);
    assert(find(tree, "Wecker in Android erstellen").props.disabled);
    await flush();
    tree = render(NativeAlarm, props);
    assert(!find(tree, "Wecker in Android erstellen").props.disabled);
    const drag = (view, dy) => {
      const p = find(view, "alarm-wheel-Minute").props;
      const g = { dx: 0, dy, numberActiveTouches: 1 };
      assert(p.onMoveShouldSetPanResponderCapture(null, g));
      p.onPanResponderGrant(null, g);
      p.onPanResponderRelease(null, g);
    };
    drag(tree, -96);
    tree = render(NativeAlarm, props);
    assert.equal(find(tree, "Minute").props.accessibilityValue.now, 2);
    drag(tree, 96);
    tree = render(NativeAlarm, props);
    assert.equal(find(tree, "Minute").props.accessibilityValue.now, 0);
    assert.deepEqual(writes, []);
    assert.deepEqual(calls, []);
    find(tree, "Minute weiter").props.onPress();
    tree = render(NativeAlarm, props);
    assert.equal(find(tree, "Minute").props.accessibilityValue.now, 1);
    find(tree, "Wochenende").props.onPress();
    tree = render(NativeAlarm, props);
    find(tree, "Entwurf speichern").props.onPress();
    await flush();
    tree = render(NativeAlarm, props);
    assert.deepEqual(
      writes.map(([key, value]) => [key, JSON.parse(value)]),
      [["alarm-draft.synthetic-user", { time: "07:01", days: [6, 0] }]],
    );
    assert(find(tree, "Entwurf speichern").props.disabled);
    find(tree, "Wecker in Android erstellen").props.onPress();
    find(tree, "Wecker in Android erstellen").props.onPress();
    assert.equal(alerts.length, 1);
    assert.deepEqual(calls, []);
    alerts.pop()[2][0].onPress();
    assert.deepEqual(calls, []);
    tree = render(NativeAlarm, props);
    find(tree, "Wecker in Android erstellen").props.onPress();
    assert.equal(alerts.length, 1);
    alerts.pop()[2][1].onPress();
    await flush();
    tree = render(NativeAlarm, props);
    assert.deepEqual(calls, [["draft", 7, 1, [7, 1]]]);
    assert(JSON.stringify(tree).includes("Prüfe dort, ob der Wecker aktiv ist."));
    find(tree, "Android-Wecker verwalten").props.onPress();
    await flush();
    assert.deepEqual(calls, [["draft", 7, 1, [7, 1]], ["list"]]);
    tree = render(NativeAlarm, props);
    find(tree, "Wecker in Android erstellen").props.onPress();
    active = false;
    alerts.pop()[2][1].onPress();
    await flush();
    assert.equal(calls.length, 2);
  } finally {
    unmount();
  }
  // A Spotlight action is only a displayed draft. Existing chosen days and
  // saved value survive, and neither SecureStore nor Android receives a write.
  active = true;
  try {
    const prefilled = { ...props, initialTime: "06:45" };
    render(NativeAlarm, prefilled);
    await flush();
    let tree = render(NativeAlarm, prefilled);
    assert.equal(find(tree, "Stunde").props.accessibilityValue.now, 6);
    assert.equal(find(tree, "Minute").props.accessibilityValue.now, 45);
    assert(find(tree, "Weckzeit 06:45 Uhr"));
    assert(find(tree, "Wochenende").props.accessibilityState.selected);
    assert(JSON.stringify(tree).includes("Gespeicherter Entwurf: am Wochenende 07:01 Uhr"));
    assert(
      JSON.stringify(tree).includes(
        "Nur ein Entwurf, nichts automatisch gespeichert oder aktiviert.",
      ),
    );
    assert.equal(writes.length, 1);
    assert.equal(calls.length, 2);
    find(tree, "Änderungen verwerfen").props.onPress();
    tree = render(NativeAlarm, prefilled);
    assert.equal(find(tree, "Stunde").props.accessibilityValue.now, 7);
    assert.equal(find(tree, "Minute").props.accessibilityValue.now, 1);
    assert.equal(writes.length, 1);
    assert.equal(calls.length, 2);
  } finally {
    unmount();
  }
  console.log(
    "Native alarm: exact Web clock math, six responsive themed JSX cases, private explicit draft, cancel, one confirmation, real synthetic OS adapter payload and stale owner passed",
  );
}
module.exports = checkNativeAlarm;
if (require.main === module)
  checkNativeAlarm().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
