const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");

const config = JSON.parse(fs.readFileSync(path.join(__dirname, "app.json"), "utf8"));
const speechPlugin = config.expo.plugins.find(
  (x) => Array.isArray(x) && x[0] === "expo-speech-recognition",
);
assert.deepEqual(speechPlugin[1].androidSpeechServicePackages, [
  "com.google.android.googlequicksearchbox",
  "com.google.android.tts",
  "com.samsung.android.bixby.agent",
]);

const { code } = transformSync(fs.readFileSync(path.join(__dirname, "Composer.js"), "utf8"), {
  plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
});
const yieldMicrotasks = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
function fixture({
  granted = true,
  canAskAgain = true,
  request,
  available = true,
  services = [],
  defaultService = null,
} = {}) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  const timers = new Map(),
    events = new Map(),
    appListeners = new Set();
  const calls = [];
  const statusProps = [];
  let clock = 0,
    valid = true,
    nextTimer = 0;
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { value: initial };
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
      const i = cursor++;
      const old = slots[i];
      if (!old || deps?.some((x, j) => !Object.is(x, old.deps?.[j]))) {
        effects.push(() => {
          old?.cleanup?.();
          slots[i] = { deps, cleanup: effect() };
        });
      }
    },
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
  };
  react.default = react;
  react.__esModule = true;
  const AppState = {
    currentState: "active",
    addEventListener(_type, fn) {
      appListeners.add(fn);
      return { remove: () => appListeners.delete(fn) };
    },
  };
  const voice = {
    async getPermissionsAsync() {
      calls.push("get");
      return { granted, canAskAgain };
    },
    async requestPermissionsAsync() {
      calls.push("request");
      const result = await (request?.() ?? Promise.resolve({ granted: true }));
      granted = result.granted;
      return result;
    },
    isRecognitionAvailable: () => available,
    getSpeechRecognitionServices: () => services,
    getDefaultRecognitionService: () => ({ packageName: defaultService }),
    start(options) {
      calls.push(["start", options]);
    },
    stop() {
      calls.push("stop");
    },
    abort() {
      calls.push("abort");
    },
  };
  const rn = {
    Animated: {},
    View: "View",
    ScrollView: "ScrollView",
    Text: "Text",
    Pressable: "Pressable",
    Modal: "Modal",
    AppState,
    Platform: { OS: "android", Version: 34 },
    useWindowDimensions: () => ({ width: 390, height: 800 }),
  };
  const cache = {
    react,
    "react-native": rn,
    "expo-linear-gradient": { LinearGradient: "LinearGradient" },
    "expo-speech-recognition": {
      ExpoSpeechRecognitionModule: voice,
      useSpeechRecognitionEvent(name, fn) {
        events.set(name, fn);
      },
    },
    "./Theme": {},
    "./VoiceDisplay": { VoiceIsland: "VoiceIsland", Transcript: "Transcript" },
    "expo-crypto": { randomUUID: require("node:crypto").randomUUID },
    "./NativeMiraLiveStatus": {
      useNativeMiraLiveStatus: (props) => {
        statusProps.push(props);
        return { control: { type: "LiveStatusControl", props: {}, children: [] } };
      },
    },
    "./Art": { MiraMark: "MiraMark" },
    "./Tools": { SUPER_TOOLS: [] },
  };
  const api = {};
  const timer = (fn, delay) => {
    const id = ++nextTimer;
    timers.set(id, { fn, at: clock + delay });
    return id;
  };
  new Function("exports", "require", "setTimeout", "clearTimeout", code)(
    api,
    (name) => {
      if (name.startsWith("lucide-react-native/")) return "Icon";
      assert(cache[name], name);
      return cache[name];
    },
    timer,
    (id) => timers.delete(id),
  );
  const props = {
    audio: {
      current: () => valid,
      owns: () => valid,
      stop: async () => true,
      speak: async (_text, opts) => {
        calls.push("speak");
        opts.onDone();
        return true;
      },
    },
    send: async () => {
      calls.push("send");
      return "Eine synthetische Antwort.";
    },
    cancel: () => calls.push("cancel"),
    close() {},
  };
  function render() {
    cursor = 0;
    effects = [];
    const node = api.Conversation(props);
    effects.forEach((effect) => effect());
    return node;
  }
  function flatten(node) {
    return Array.isArray(node)
      ? node.flatMap(flatten)
      : node && typeof node === "object"
        ? [node, ...flatten(node.children)]
        : [];
  }
  function contains(text) {
    return JSON.stringify(render()).includes(text);
  }
  function press(label) {
    const found = flatten(render()).find((n) => n.props?.accessibilityLabel === label);
    assert(found, label);
    found.props.onPress();
  }
  const emit = (event, payload) => events.get(event)?.(payload);
  function foreground(state) {
    AppState.currentState = state;
    for (const fn of appListeners) fn(state);
  }
  async function advance(ms) {
    const until = clock + ms;
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > until) break;
      clock = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
      await yieldMicrotasks();
    }
    clock = until;
    await yieldMicrotasks();
  }
  function dispose() {
    for (const slot of slots) slot?.cleanup?.();
    valid = false;
  }
  render();
  return {
    calls,
    statusProps,
    contains,
    press,
    emit,
    foreground,
    advance,
    dispose,
    invalidate: () => {
      valid = false;
    },
    count: (name) => calls.filter((x) => (Array.isArray(x) ? x[0] : x) === name).length,
  };
}
const on = "Sprachgespräch mit Mira starten";
const off = "Sprachgespräch beenden und Mikrofon ausschalten";
(async () => {
  // A granted permission is checked without opening a new Android dialog.
  let f = fixture();
  await yieldMicrotasks();
  assert.equal(f.count("get"), 1);
  assert.equal(f.count("request"), 0);
  assert.equal(f.count("start"), 1);
  const statusKey = f.statusProps[0].sessionKey;
  assert.match(statusKey, /^[0-9a-f-]{36}$/);
  f.emit("start");
  assert(f.contains("Ich höre zu."));
  assert(f.contains("LiveStatusControl"));
  assert.equal(f.statusProps.at(-1).sessionKey, statusKey);
  assert.equal(f.statusProps.at(-1).phase, "listening");
  assert.equal(f.statusProps.at(-1).paused, false);
  f.press(off);
  assert(f.contains("Das Mikrofon ist aus."));
  assert.equal(f.statusProps.at(-1).sessionKey, statusKey);
  assert.equal(f.statusProps.at(-1).paused, true);
  assert.equal(f.count("abort"), 1);
  f.emit("end");
  f.emit("error", { error: "no-speech" });
  await f.advance(10000);
  assert.equal(f.count("start"), 1);
  f.press(on);
  await yieldMicrotasks();
  assert.equal(f.count("start"), 2);
  f.invalidate();
  f.contains("LiveStatusControl");
  assert.equal(f.statusProps.at(-1).sessionKey, null);
  f.dispose();

  // First-use permission interrupts the activity: never start in background,
  // then resume once when the granted foreground session returns.
  let grant;
  f = fixture({
    granted: false,
    request: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  await yieldMicrotasks();
  assert.equal(f.count("request"), 1);
  f.foreground("background");
  grant({ granted: true });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  f.foreground("active");
  assert.equal(f.count("start"), 1);
  f.emit("start");
  f.foreground("background");
  assert.equal(f.count("abort"), 1);
  f.foreground("active");
  await f.advance(15000);
  assert.equal(f.count("start"), 1);
  assert(f.contains("Das Mikrofon ist aus."));
  f.dispose();

  // A late permission result cannot revive a deliberately muted or released session.
  f = fixture({
    granted: false,
    request: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  await yieldMicrotasks();
  f.press(off);
  grant({ granted: true });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  f.dispose();
  f = fixture({
    granted: false,
    request: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  await yieldMicrotasks();
  f.invalidate();
  grant({ granted: true });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  f.dispose();

  // Silence and Android speech-timeout get at most two bounded retries.
  f = fixture();
  await yieldMicrotasks();
  for (const reason of ["no-speech", "speech-timeout"]) {
    f.emit("start");
    f.emit("error", { error: reason });
    f.emit("end"); // same attempt's terminal event must not schedule twice
    await f.advance(600);
  }
  assert.equal(f.count("start"), 3);
  assert.equal(f.count("request"), 0);
  f.emit("start");
  f.emit("end");
  assert(f.contains("Keine Sprache erkannt."));
  await f.advance(30000);
  assert.equal(f.count("start"), 3);
  f.press(on);
  await yieldMicrotasks();
  assert.equal(f.count("start"), 4);
  f.dispose();

  // Background or manual mute during a scheduled retry cancels it.
  for (const leave of [(g) => g.foreground("background"), (g) => g.press(off)]) {
    f = fixture();
    await yieldMicrotasks();
    f.emit("start");
    f.emit("error", { error: "no-speech" });
    leave(f);
    f.foreground("active");
    await f.advance(10000);
    assert.equal(f.count("start"), 1);
    f.dispose();
  }

  f = fixture({ granted: false, canAskAgain: false });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  assert.equal(f.count("request"), 0);
  assert(f.contains("Mikrofonzugriff erforderlich."));
  f.dispose();
  f = fixture({ available: false });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  assert(f.contains("Android-Spracherkennung ist nicht verfügbar."));
  f.dispose();

  // A different installed recognition service is never chosen automatically.
  f = fixture({
    available: false,
    defaultService: "com.samsung.android.bixby.agent",
    services: ["com.samsung.android.bixby.agent", "com.google.android.tts"],
  });
  await yieldMicrotasks();
  assert.equal(f.count("start"), 0);
  assert(f.contains("Google-Sprachdienst ausprobieren"));
  f.press("Google-Sprachdienst ausprobieren");
  await yieldMicrotasks();
  assert.equal(f.count("start"), 1);
  assert.equal(
    f.calls.find((x) => Array.isArray(x) && x[0] === "start")[1].androidRecognitionServicePackage,
    "com.google.android.tts",
  );
  f.dispose();
  f = fixture({
    available: false,
    defaultService: "com.google.android.tts",
    services: ["com.google.android.tts"],
  });
  await yieldMicrotasks();
  assert(!f.contains("Google-Sprachdienst ausprobieren"));
  assert.equal(f.count("start"), 0);
  f.dispose();

  // An actual final recognition result sends once, reads back once, and rearms.
  f = fixture();
  await yieldMicrotasks();
  f.emit("start");
  await f.emit("result", { results: [{ transcript: "Synthetische Frage" }], isFinal: true });
  f.emit("end");
  await f.advance(300);
  assert.equal(f.count("send"), 1);
  assert.equal(f.count("speak"), 1);
  assert.equal(f.count("start"), 2);
  f.dispose();
  console.log(
    "Mira Live: actual component permission, foreground, silence, mute and final result lifecycle passed",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
