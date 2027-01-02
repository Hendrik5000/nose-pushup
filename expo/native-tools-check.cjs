const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { transformSync } = require("@babel/core");
let state = [],
  refs = [],
  effects = [],
  scheduled = [],
  stateChanged = false,
  hook = 0,
  refAt = 0,
  effectAt = 0,
  light = false,
  dimensions = { width: 390, height: 800, fontScale: 1 };
const react = {
  __esModule: true,
  createContext: () => ({}),
  useContext: () => ({ light, sound: true }),
  forwardRef: (fn) => (props) => fn(props, null),
  Fragment: "Fragment",
  useState(initial) {
    const i = hook++;
    if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
    return [
      state[i],
      (v) => {
        const next = typeof v === "function" ? v(state[i]) : v;
        if (!Object.is(state[i], next)) stateChanged = true;
        state[i] = next;
      },
    ];
  },
  useRef(value) {
    const i = refAt++;
    return refs[i] ?? (refs[i] = { current: value });
  },
  useEffect(fn, deps) {
    const i = effectAt++,
      prev = effects[i];
    if (!prev || !deps || !deps.every((d, x) => d === prev.deps[x])) {
      scheduled.push(() => {
        prev?.dispose?.();
        effects[i] = { deps: deps ?? [], dispose: fn() };
      });
    }
  },
  createElement(type, props, ...children) {
    if (typeof type === "function") return type({ ...props, children });
    return { type, props: props || {}, children };
  },
};
react.default = react;
const copied = [];
let appListener = null;
let keyboardHideListener = null;
let keyboardDismissals = 0;
const native = {
  Keyboard: {
    addListener(event, listener) {
      assert.equal(event, "keyboardDidHide");
      keyboardHideListener = listener;
      return {
        remove() {
          if (keyboardHideListener === listener) keyboardHideListener = null;
        },
      };
    },
    dismiss() {
      keyboardDismissals++;
    },
  },
  ...Object.fromEntries(
    [
      "View",
      "Text",
      "TextInput",
      "Pressable",
      "ScrollView",
      "Modal",
      "KeyboardAvoidingView",
      "Image",
    ].map((key) => [key, key]),
  ),
  Platform: { OS: "android" },
  UIManager: { getViewManagerConfig: (name) => (name === "AloBoardCanvas" ? {} : null) },
  requireNativeComponent: (name) => name,
  PanResponder: { create: (config) => ({ panHandlers: config }) },
  AccessibilityInfo: {
    addEventListener: () => ({ remove() {} }),
    isReduceMotionEnabled: async () => true,
  },
  useWindowDimensions: () => dimensions,
  AppState: {
    addEventListener(_, fn) {
      appListener = fn;
      return {
        remove() {
          appListener = null;
        },
      };
    },
  },
  NativeModules: {
    AloTextPicker: {
      copyMiraAnswer: async (value) => {
        copied.push(value);
        return true;
      },
    },
  },
};
const storage = new Map();
const dailyVault = {
  getItemAsync: async (key) => storage.get(key) ?? null,
  setItemAsync: async (key, value) => {
    storage.set(key, value);
  },
};
let uuidSeq = 0;
const cache = {
  "./client": {},
  "./Workout": { Workout: "Workout" },
  "expo-crypto": {
    randomUUID: () => "00000000-0000-4000-8000-" + String(++uuidSeq).padStart(12, "0"),
  },
  "expo-secure-store": dailyVault,
  react,
  "react-native": native,
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "react-native-svg": {
    __esModule: true,
    default: "Svg",
    Circle: "Circle",
    Path: "Path",
    Defs: "Defs",
    RadialGradient: "RadialGradient",
    Stop: "Stop",
    G: "G",
    Ellipse: "Ellipse",
    Rect: "Rect",
  },
  "./MarketBlocks": { useLocal: (key, initial) => [...react.useState(initial), true] },
};
function load(name) {
  if (name === "@zxing/library") return require("@zxing/library");
  if (name === "pdf-lib") return require("pdf-lib");
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const basename = name.endsWith(".ts") || name.endsWith(".js") ? name.slice(0, -3) : name;
  const file = [".js", ".ts", ".tsx"]
    .map((ext) => path.join(__dirname, basename + ext))
    .find((f) => fs.existsSync(f));
  assert(file, name);
  const mod = {};
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  new Function("exports", "require", code)(mod, load);
  cache[name] = mod;
  return mod;
}
function reset() {
  effects.forEach((e) => e?.dispose?.());
  state = [];
  refs = [];
  effects = [];
  scheduled = [];
}
function render(Component, props) {
  hook = refAt = effectAt = 0;
  scheduled = [];
  const tree = Component(props);
  for (const fn of scheduled) fn();
  return tree;
}
// Model React's Object.is state bailout: an effect that only sets identical
// primitive values must not magically receive another render from the harness.
function renderUntilSettled(Component, props) {
  for (let pass = 0; pass < 10; pass++) {
    stateChanged = false;
    const tree = render(Component, props);
    if (!stateChanged) return tree;
  }
  throw Error("Render did not settle");
}
function nodes(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((item) => nodes(item, predicate));
  if (!node || typeof node !== "object") return [];
  return [
    ...(predicate(node) ? [node] : []),
    ...nodes(node.children?.length ? node.children : node.props?.children, predicate),
  ];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!node || typeof node !== "object") return "";
  return text(node.children?.length ? node.children : node.props?.children);
}
function press(tree, label) {
  const found = nodes(
    tree,
    (n) => n.type === "Pressable" && (n.props.accessibilityLabel === label || text(n) === label),
  );
  assert.equal(found.length, 1, label);
  assert(!found[0].props.disabled, label);
  found[0].props.onPress();
}
function field(tree, label, content) {
  const found = nodes(tree, (n) => n.type === "TextInput" && n.props.accessibilityLabel === label);
  assert.equal(found.length, 1, label);
  found[0].props.onChangeText(content);
}
async function run() {
  await import("./native-pdf-check.mjs");
  await import("./native-prompt-shelf-check.mjs");
  await import("./native-capsule-check.mjs");
  await import("./native-capsule-date-check.mjs");
  await import("./native-incoming-share-check.mjs");
  await import("./native-world-check.mjs");
  await import("./native-device-check-check.mjs");
  await import("./native-whiteboard-check.mjs");
  await import("./native-study-check.mjs");
  await import("./native-image-crop-check.mjs");
  const catalog = load("./native-tool-catalog"),
    { nativeToolColors } = load("./app-icon-colors");
  const { ToolsCatalogView, ToolModal, nativeToolDialogMaxHeight } = load("./NativeToolsApp");
  await require("./native-freetime-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    storage,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-pdf-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-qr-view-test.cjs")({
    load,
    render,
    renderUntilSettled,
    reset,
    nodes,
    text,
    press,
    field,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  require("./native-tool-page-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-arcade-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    tools: nativeToolColors,
    storage,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-boss-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    tools: nativeToolColors,
    storage,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-privacy-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    tools: nativeToolColors,
    storage,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-food-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    tools: nativeToolColors,
    storage,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-spaces-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    native,
    storage,
    cache,
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-today-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    tools: nativeToolColors,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-shortcuts-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    tools: nativeToolColors,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-collections-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    tools: nativeToolColors,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-quick-capture-check.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-saved-search-check.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
  });
  await require("./native-muscles-check.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-study-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-whiteboard-view-test.cjs")({
    load,
    render,
    reset,
    nodes,
    text,
    press,
    field,
    dimensions: (v) => {
      dimensions = v;
    },
    theme: (v) => {
      light = v;
    },
    tools: nativeToolColors,
  });
  await require("./native-sleep-fit-test.cjs")({
    load,
    render,
    reset,
    text,
    nodes,
    press,
    dimensions: (value) => {
      dimensions = value;
    },
    theme: (value) => {
      light = value;
    },
    tools: nativeToolColors,
  });
  await require("./native-body-view-test.cjs")({
    hideKeyboard: () => keyboardHideListener?.(),
    dismissals: () => keyboardDismissals,
    load,
    render,
    reset,
    text,
    nodes,
    press,
    field,
    dimensions: (value) => {
      dimensions = value;
    },
    theme: (value) => {
      light = value;
    },
    tools: nativeToolColors,
  });
  await require("./native-image-workshop-view-test.cjs")({
    load,
    render,
    reset,
    text,
    nodes,
    press,
    field,
    dimensions: (value) => {
      dimensions = value;
    },
    theme: (value) => {
      light = value;
    },
    tools: nativeToolColors,
  });
  const { draftFieldHeight, draftRemaining } = load("./native-draft-layout");
  assert.equal(draftFieldHeight(0, 1), 48);
  assert.equal(draftFieldHeight(100, 1), 100);
  assert.equal(draftFieldHeight(1000, 1), 180);
  assert.equal(draftFieldHeight(NaN, 1.8), 64);
  assert.equal(draftFieldHeight(-100, 1), 48);
  assert.equal(draftRemaining("", 4000), null);
  assert.equal(draftRemaining("a".repeat(3800), 4000), "Noch 200 Zeichen");
  assert.equal(draftRemaining("a".repeat(4000), 4000), "Mehr passt hier nicht hinein.");

  assert.equal(nativeToolDialogMaxHeight(800, 736, false), 736 * 0.92);
  assert.equal(nativeToolDialogMaxHeight(800, 330, false), 298);
  assert.equal(nativeToolDialogMaxHeight(800, null, false), 800 * 0.92);
  assert.equal(nativeToolDialogMaxHeight(800, 736, true), "100%");
  {
    const { MetronomePanel, WheelPanel } = load("./NativeTrainingExtras");
    const props = {
      tone: nativeToolColors(0, false),
      uid: "owner",
      current: () => true,
      reduceMotion: true,
    };
    const calls = [];
    native.DeviceEventEmitter = { addListener: () => ({ remove() {} }) };
    native.NativeModules.AloMetronome = Object.fromEntries(
      ["start", "configure", "stop"].map((k) => [k, (...args) => calls.push([k, ...args])]),
    );
    const metro = () => render(MetronomePanel, props);
    press(metro(), "Start");
    assert.deepEqual(calls[0].slice(2), [90, 4]);
    field(metro(), "Schläge pro Minute", "130");
    metro();
    assert.deepEqual(calls[1], ["configure", calls[0][1], 130, 4]);
    appListener("background");
    assert.deepEqual(calls[2], ["stop", calls[0][1]]);
    press(metro(), "Start");
    reset();
    assert.deepEqual(calls[4], ["stop", calls[3][1]]);
    native.Animated = {
      Value: class {
        stopAnimation() {}
        setValue(v) {
          this.value = v;
        }
        interpolate() {
          return "0deg";
        }
      },
      View: "AnimatedView",
    };
    cache["expo-crypto"].getRandomBytes = () => [0];
    cache["./client"].db = {
      from(table) {
        return {
          select() {
            return this;
          },
          eq(col, id) {
            assert.equal(table, "profiles");
            assert.equal(col, "id");
            assert.equal(id, props.uid);
            return this;
          },
          maybeSingle() {
            return { data: { personal_bests: { pushup: 10 }, best_count: 20 } };
          },
          order() {
            return {
              data: [
                {
                  id: "pushup",
                  name: "Liegestütze",
                  unit: "reps",
                  detection_type: "touch",
                  description: null,
                },
              ],
            };
          },
        };
      },
    };
    const wheel = () => render(WheelPanel, props);
    wheel();
    await new Promise((resolve) => setImmediate(resolve));
    press(wheel(), "Drehen");
    press(wheel(), "Los geht’s");
    const plan = nodes(wheel(), (n) => n.type === "Workout")[0].props;
    assert.equal(plan.uid, props.uid);
    assert.equal(plan.exercise.id, "pushup");
    assert.deepEqual(
      [plan.initialPlan.sets, plan.initialPlan.reps, plan.initialPlan.rest],
      [3, 12, 60],
    );
    reset();
    const pendingTool = { current: "metronome" };
    const fromAction = () =>
      render(load("./NativeToolsApp").NativeToolsApp, {
        ...props,
        pendingTool,
        account: { owner: props.uid, current: () => true, epoch: 1 },
        routeCurrent: () => true,
      });
    fromAction();
    assert.equal(pendingTool.current, null);
    assert(text(fromAction()).includes("Schläge pro Minute"));
    reset();
  }
  {
    const { NativePromptShelf } = load("./NativePromptShelf");
    let valid = true,
      opened = [];
    const props = {
      tone: nativeToolColors(60, false),
      uid: "prompt-ui",
      current: () => valid,
      openMira: (text) => {
        opened.push(text);
        return "ready";
      },
    };
    const screen = () => render(NativePromptShelf, props);
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    screen();
    await settle();
    field(screen(), "Titel", "Merken");
    field(screen(), "Prompt", "Erste Zeile\nZweite Zeile");
    press(screen(), "Speichern");
    await settle();
    assert(text(screen()).includes("Erste Zeile\nZweite Zeile"));
    press(screen(), "Merken in Mira öffnen");
    assert.deepEqual(opened, ["Erste Zeile\nZweite Zeile"]);
    press(screen(), "Merken bearbeiten");
    field(screen(), "Titel", "Anders");
    press(screen(), "Änderungen speichern");
    await settle();
    assert(text(screen()).includes("Anders"));
    press(screen(), "Anders löschen");
    await settle();
    assert(!text(screen()).includes("Erste Zeile"));
    press(screen(), "Rückgängig");
    await settle();
    assert(text(screen()).includes("Erste Zeile"));
    const old = screen();
    valid = false;
    press(old, "Anders in Mira öffnen");
    assert.equal(opened.length, 1);
    assert.equal(screen(), null);
    reset();
  }
  {
    const { NativePromptShelf } = load("./NativePromptShelf");
    let valid = true,
      owner = "prompt-ui";
    const props = {
      tone: nativeToolColors(130, false),
      current: () => valid,
      travel: true,
      openMira: () => {
        throw Error("Travel must never open Mira");
      },
    };
    const screen = () => render(NativePromptShelf, { ...props, uid: owner });
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    screen();
    await settle();
    assert(!text(screen()).includes("Anders"));
    field(screen(), "Titel", "Berlin");
    field(screen(), "Buchungsnotizen und Checkliste", "Zug 8:14");
    press(screen(), "Zeile zum Abhaken");
    assert.equal(
      nodes(
        screen(),
        (n) =>
          n.type === "TextInput" && n.props.accessibilityLabel === "Buchungsnotizen und Checkliste",
      )[0].props.value,
      "Zug 8:14\n[ ] ",
    );
    field(screen(), "Buchungsnotizen und Checkliste", "Zug 8:14\n[ ] Ticket\n[X] Tasche");
    press(screen(), "Speichern");
    await settle();
    assert(text(screen()).includes("1 von 2"));
    assert(!text(screen()).includes("In Mira öffnen"));
    press(screen(), "Ticket");
    await settle();
    assert(text(screen()).includes("2 von 2"));
    const old = screen();
    owner = "travel-other";
    assert(!text(screen()).includes("Berlin"));
    await settle();
    assert(!text(screen()).includes("Berlin"));
    owner = "prompt-ui";
    screen();
    await settle();
    press(old, "Ticket");
    await settle();
    assert(text(screen()).includes("2 von 2"));
    press(screen(), "Ticket");
    await settle();
    assert(text(screen()).includes("1 von 2"));
    press(screen(), "Berlin bearbeiten");
    field(screen(), "Titel", "Berlin 2");
    press(screen(), "Änderungen speichern");
    await settle();
    press(screen(), "Berlin 2 löschen");
    await settle();
    assert(!text(screen()).includes("Zug 8:14"));
    press(screen(), "Rückgängig");
    await settle();
    assert(text(screen()).includes("Zug 8:14"));
    assert(storage.get("tools.prompts.prompt-ui").includes("Anders"));
    valid = false;
    assert.equal(screen(), null);
    reset();
  }
  {
    const { NativePromptShelf } = load("./NativePromptShelf");
    let inbox = true,
      owner = "share-ui",
      valid = true;
    const screen = () =>
      render(NativePromptShelf, {
        tone: nativeToolColors(180, false),
        uid: owner,
        current: () => valid,
        inbox,
        travel: !inbox,
        openMira: () => {
          throw Error("No Mira handoff");
        },
      });
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    screen();
    await settle();
    field(screen(), "Titel", "Link 1");
    field(screen(), "Text oder Link", "https://example.invalid/untrusted");
    field(screen(), "Ordner", "Schule");
    press(screen(), "Speichern");
    await settle();
    assert(text(screen()).includes("Schule"));
    assert(text(screen()).includes("https://example.invalid/untrusted"));
    assert(!text(screen()).includes("In Mira öffnen"));
    press(screen(), "Link 1 in die Reisemappe");
    await settle();
    assert(text(screen()).includes("Zur Reisemappe kopiert."));
    const old = screen();
    inbox = false;
    assert(!text(screen()).includes("Schule"));
    await settle();
    assert(text(screen()).includes("Link 1"));
    assert(text(screen()).includes("https://example.invalid/untrusted"));
    assert(!text(screen()).includes("Schule"));
    inbox = true;
    screen();
    await settle();
    press(old, "Link 1 in die Reisemappe");
    await settle();
    assert.equal(JSON.parse(storage.get("tools.travel.share-ui")).length, 1);
    owner = "share-other";
    assert(!text(screen()).includes("Link 1"));
    await settle();
    assert(!text(screen()).includes("Link 1"));
    owner = "share-ui";
    screen();
    await settle();
    press(screen(), "Link 1 bearbeiten");
    field(screen(), "Ordner", "Reise");
    press(screen(), "Änderungen speichern");
    await settle();
    assert(text(screen()).includes("Reise"));
    press(screen(), "Link 1 löschen");
    await settle();
    assert(!text(screen()).includes("Link 1"));
    press(screen(), "Rückgängig");
    await settle();
    assert(text(screen()).includes("Link 1"));
    assert.equal(JSON.parse(storage.get("tools.inbox.share-ui"))[0].tag, "Reise");
    valid = false;
    assert.equal(screen(), null);
    reset();
  }
  {
    const { NativeShareReview } = load("./NativeShareReview");
    const { inboxShelf } = load("./NativePromptShelf");
    let authorized = true,
      pending = true,
      alerts = 0;
    native.Alert = {
      alert: () => {
        alerts++;
      },
    };
    const account = { owner: "incoming-review-ui", epoch: 1, current: () => authorized };
    const record = Object.freeze({
      id: 1,
      owner: account.owner,
      epoch: 1,
      text: "https://example.invalid/untrusted",
    });
    const props = {
      record,
      account,
      accountLabel: "Synthetic account",
      isPending: (r) => pending && r === record,
      finish: (r) => {
        if (!pending || r !== record) return false;
        pending = false;
        return true;
      },
    };
    const screen = () => render(NativeShareReview, props);
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    const initial = screen();
    assert(text(initial).includes("Synthetic account"));
    assert.deepEqual(await inboxShelf.read(account.owner, () => true), []);
    assert.equal(
      nodes(
        initial,
        (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Geteilter Text",
      )[0].props.value,
      record.text,
    );
    field(screen(), "Titel des geteilten Texts", "Gespeicherter Link");
    field(screen(), "Ordner des geteilten Texts", "Test");
    press(screen(), "In Sharebox speichern");
    await settle();
    const [saved] = await inboxShelf.read(account.owner, () => true);
    assert.deepEqual(
      { title: saved.title, text: saved.text, tag: saved.tag },
      { title: "Gespeicherter Link", text: record.text, tag: "Test" },
    );
    assert.equal(alerts, 1);
    assert.equal(screen(), null);
    assert.deepEqual(await inboxShelf.read("other-share-review", () => true), []);
    pending = true;
    reset();
    const old = screen();
    authorized = false;
    press(old, "In Sharebox speichern");
    await settle();
    assert.equal((await inboxShelf.read(account.owner, () => true)).length, 1);
    assert.equal(alerts, 1);
    reset();
    authorized = true;
    pending = true;
    press(screen(), "Verwerfen");
    assert.equal(screen(), null);
    assert.equal((await inboxShelf.read(account.owner, () => true)).length, 1);
    delete native.Alert;
    reset();
  }
  {
    const { NativeDiary, diaryStore } = load("./NativeDiary");
    let day = "2027-01-02",
      valid = true;
    const props = {
      tone: nativeToolColors(130, false),
      uid: "diary-ui",
      current: () => valid,
      today: () => day,
    };
    const screen = () => render(NativeDiary, props),
      settle = () => new Promise((resolve) => setImmediate(resolve));
    const input = (tree) =>
      nodes(tree, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Heute")[0].props
        .value;
    screen();
    await settle();
    const diaryField = (tree) =>
      nodes(tree, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Heute")[0];
    assert.equal(diaryField(screen()).props.style.height, 48);
    assert(!text(screen()).includes("0/4000"));
    press(screen(), "Gut");
    const selected = nodes(
      screen(),
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Gut",
    )[0];
    assert.equal(selected.props.style.backgroundColor, props.tone.soft);
    assert.equal(selected.props.style.minHeight, 60);
    assert.equal(selected.props.accessibilityState.selected, true);
    for (const width of [320, 390, 768])
      for (const mode of [false, true]) {
        dimensions = { width, height: 800, fontScale: 1.8 };
        light = mode;
        assert.equal(diaryField(screen()).props.style.height, 64);
      }
    dimensions = { width: 390, height: 800, fontScale: 1 };
    light = false;
    field(screen(), "Heute", "Nur lokal\nEine zweite Zeile");
    diaryField(screen()).props.onContentSizeChange({
      nativeEvent: { contentSize: { height: 120 } },
    });
    assert.equal(diaryField(screen()).props.style.height, 120);
    press(screen(), "Speichern");
    await settle();
    assert(text(screen()).includes("Heute gespeichert."));
    assert.equal((await diaryStore.read(props.uid, () => true))[0].mood, 4);
    assert.deepEqual(await diaryStore.read("anderes-konto", () => true), []);
    reset();
    screen();
    await settle();
    assert.equal(input(screen()), "Nur lokal\nEine zweite Zeile");
    day = "2027-01-03";
    press(screen(), "Heutigen Tag öffnen");
    screen();
    await settle();
    assert.equal(input(screen()), "");
    assert(text(screen()).includes("Nur lokal"));
    press(screen(), "Eintrag vom 2027-01-02 entfernen");
    await settle();
    assert(!text(screen()).includes("Nur lokal"));
    press(screen(), "Rückgängig");
    await settle();
    assert(text(screen()).includes("Nur lokal"));
    field(screen(), "Heute", "Soll nicht gespeichert werden");
    const old = screen();
    valid = false;
    press(old, "Speichern");
    await settle();
    assert.equal((await diaryStore.read(props.uid, () => true)).length, 1);
    assert.equal(screen(), null);
    reset();
  }
  {
    const { NativeCapsule } = load("./NativeCapsule");
    const { createCapsuleStore } = load("./native-capsule");
    let day = "2027-01-31",
      valid = true,
      owner = "capsule-ui";
    const store = createCapsuleStore(dailyVault, () => day);
    const props = () => ({
      tone: nativeToolColors(90, false),
      uid: owner,
      current: () => valid,
      today: () => day,
      store,
    });
    const screen = () => render(NativeCapsule, props());
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    const message = "Nur für später\nZweite Zeile";
    screen();
    await settle();
    const capsuleField = (tree) =>
      nodes(
        tree,
        (n) =>
          n.type === "TextInput" && n.props.accessibilityLabel === "Nachricht an dein späteres Ich",
      )[0];
    assert.equal(capsuleField(screen()).props.style.height, 48);
    assert(!text(screen()).includes("0/4000"));
    assert(!text(screen()).includes("Datum aktualisieren"));
    for (const width of [320, 390, 768])
      for (const mode of [false, true]) {
        dimensions = { width, height: 800, fontScale: 1.8 };
        light = mode;
        assert.equal(capsuleField(screen()).props.style.height, 64);
      }
    dimensions = { width: 390, height: 800, fontScale: 1 };
    light = false;
    field(screen(), "Nachricht an dein späteres Ich", message);
    capsuleField(screen()).props.onContentSizeChange({
      nativeEvent: { contentSize: { height: 1000 } },
    });
    assert.equal(capsuleField(screen()).props.style.height, 180);
    press(screen(), "Eigener Tag");
    assert(!nodes(screen(), (n) => n.props?.accessibilityLabel === "Kalender öffnen").length);
    native.NativeModules.AloCapsuleDate = {
      chooseDate: async (minimum, initial) => {
        assert.equal(minimum, "2027-02-01");
        assert.equal(initial, "2027-02-01");
        return "2027-02-01";
      },
    };
    press(screen(), "Kalender öffnen");
    await settle();
    assert.equal(
      nodes(
        screen(),
        (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Eigenes Öffnungsdatum",
      )[0].props.value,
      "2027-02-01",
    );
    delete native.NativeModules.AloCapsuleDate;
    const selected = nodes(
      screen(),
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Eigener Tag",
    )[0];
    assert.equal(selected.props.style.backgroundColor, props().tone.ink);
    assert.equal(selected.props.accessibilityState.checked, true);

    field(screen(), "Eigenes Öffnungsdatum", "2027-02-01");
    press(screen(), "Verschließen");
    await settle();
    assert(text(screen()).includes("Noch 1 Tag"));
    assert(!text(screen()).includes(message));
    assert(
      !nodes(
        screen(),
        (n) =>
          n.type === "Pressable" && String(n.props.accessibilityLabel).startsWith("Jetzt öffnen"),
      ).length,
    );
    press(screen(), "Kapsel 1 entfernen");
    await settle();
    assert(!text(screen()).includes("Noch 1 Tag"));
    press(screen(), "Rückgängig");
    await settle();
    assert(text(screen()).includes("Noch 1 Tag"));
    reset();
    screen();
    await settle();
    assert(text(screen()).includes("Noch 1 Tag"));
    day = "2027-02-01";
    press(screen(), "Datum aktualisieren");
    press(screen(), "Jetzt öffnen · Kapsel 1");
    await settle();
    assert(text(screen()).includes(message));
    const oldLetter = screen();
    owner = "capsule-other";
    assert.equal(screen(), null);
    await settle();
    assert(!text(screen()).includes(message));
    press(oldLetter, "Zurück zu den Kapseln");
    assert.deepEqual(await store.read(owner, () => true), []);
    owner = "capsule-ui";
    screen();
    await settle();
    const old = screen();
    assert(text(old).includes("Noch einmal lesen"));
    owner = "capsule-other";
    screen();
    await settle();
    owner = "capsule-ui";
    screen();
    await settle();
    press(old, "Noch einmal lesen · Kapsel 1");
    await settle();
    assert(!text(screen()).includes(message));
    press(screen(), "Noch einmal lesen · Kapsel 1");
    await settle();
    assert(text(screen()).includes(message));
    valid = false;
    assert.equal(screen(), null);
    reset();
  }
  {
    const { NativeCapsule } = load("./NativeCapsule");
    const { createCapsuleStore } = load("./native-capsule");
    let owner = "date-ui",
      valid = true,
      reply,
      calls = 0;
    const store = createCapsuleStore(dailyVault, () => "2027-01-31");
    const screen = () =>
      render(NativeCapsule, {
        tone: nativeToolColors(90, false),
        uid: owner,
        current: () => valid,
        today: () => "2027-01-31",
        store,
      });
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    native.NativeModules.AloCapsuleDate = {
      chooseDate: () => {
        calls++;
        return new Promise((r) => {
          reply = r;
        });
      },
    };
    screen();
    await settle();
    press(screen(), "Eigener Tag");
    const button = screen();
    press(button, "Kalender öffnen");
    press(button, "Kalender öffnen");
    assert.equal(calls, 1);
    owner = "date-other";
    assert.equal(screen(), null);
    await settle();
    owner = "date-ui";
    screen();
    await settle();
    reply("2027-02-10");
    await settle();
    press(screen(), "Eigener Tag");
    assert.equal(
      nodes(
        screen(),
        (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Eigenes Öffnungsdatum",
      )[0].props.value,
      "",
    );
    assert.deepEqual(await store.read(owner, () => true), []);
    assert.deepEqual(await store.read("date-other", () => true), []);
    valid = false;
    assert.equal(screen(), null);
    delete native.NativeModules.AloCapsuleDate;
    reset();
  }
  {
    for (const component of ["Path", "G", "Circle", "Rect", "Ellipse"])
      cache["react-native-svg"][component] = component;
    const { WorldProgress } = load("./NativeWorld");
    const { reconcileLifeFacts } = load("./life-rpg");
    const { facts } = reconcileLifeFacts({ workouts: 5, battles: 0, friends: 2, longestStreak: 7 });
    let valid = true;
    const props = { facts, current: () => valid, hour: 22 };
    function globe(tree) {
      return nodes(
        tree,
        (n) =>
          n.type === "G" &&
          typeof n.props.opacity === "number" &&
          String(n.props.transform).includes("scale("),
      );
    }
    for (const width of [320, 390, 768])
      for (const mode of [false, true]) {
        reset();
        light = mode;
        dimensions = { width, height: 800, fontScale: 1.5 };
        const screen = () => render(WorldProgress, props);
        let view = screen();
        assert(text(view).includes("Größe 4 · Mindestwert."));
        assert(text(view).includes("Intelligenz · Nicht verfügbar"));
        assert.equal(globe(view).length, 9);
        assert.equal(globe(view).filter((n) => n.props.opacity === 0.22).length, 3);
        assert(nodes(view, (n) => n.type === "Rect" && n.props.fill === "#1b2457").length === 1);
        press(view, "2 Berge");
        view = screen();
        assert(text(view).includes("Noch 70 Punkte auf Basis des Mindestwerts."));
        assert.equal(globe(view).filter((n) => n.props.opacity === 1).length, 2);
        press(view, "Intelligenz · Nicht verfügbar");
        view = screen();
        assert(text(view).includes("Die nötigen Quellen sind in Android noch nicht verfügbar."));
        assert.equal(globe(view).filter((n) => n.props.opacity === 1).length, 0);
        props.hour = 7;
        assert(
          nodes(screen(), (n) => n.type === "Rect" && n.props.fill === "#ffd2c2").length === 1,
        );
        props.hour = 22;
      }
    const last = render(WorldProgress, props);
    valid = false;
    press(last, "2 Berge");
    assert.equal(render(WorldProgress, props), null);
    reset();
    light = false;
    dimensions = { width: 390, height: 800, fontScale: 1 };
  }
  {
    reset();
    const { NativeConnectionCheck } = load("./NativeConnectionCheck");
    let valid = true,
      reads = 0;
    let report = {
      network: "validated",
      microphone: "denied",
      volume: "configured",
      outputs: ["wired", "device"],
    };
    const bridge = {
      getDeviceStatus: async () => {
        reads++;
        return report;
      },
    };
    const props = { tone: nativeToolColors(-70, false), current: () => valid, bridge };
    const screen = () => render(NativeConnectionCheck, props);
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    screen();
    await settle();
    let view = screen();
    assert(text(view).includes("Android bestätigt Internetzugang"));
    assert(text(view).includes("Keine Mikrofonberechtigung"));
    assert(text(view).includes("Gerätelautsprecher / Hörer · Kabelgebunden"));
    assert(text(view).includes("Nexus-Anrufe bleiben ausgeschaltet"));
    assert.equal(reads, 1);
    report = { network: "offline", microphone: "permission", volume: "muted", outputs: [] };
    press(view, "Status neu prüfen");
    await settle();
    view = screen();
    assert(text(view).includes("Kein aktiver Internetzugang"));
    assert(text(view).includes("Medienlautstärke stumm oder null"));
    assert(reads === 2);
    report = { ...report, privateDevice: "sensitive malicious device name" };
    press(view, "Status neu prüfen");
    await settle();
    view = screen();
    assert(text(view).includes("Gerätestatus konnte nicht gelesen werden"));
    assert(!text(view).includes("sensitive malicious device name"));
    const old = view;
    valid = false;
    press(old, "Status neu prüfen");
    await settle();
    assert(reads === 3);
    assert.equal(screen(), null);
    reset();
    const none = { ...props, current: () => true, bridge: null };
    render(NativeConnectionCheck, none);
    await settle();
    assert(text(render(NativeConnectionCheck, none)).includes("Nicht auf diesem Gerät verfügbar."));
    reset();
  }
  const { StrengthPanel, PlatesPanel, WarmupPanel, ClipboardPanel } = load("./NativeToolPanels");
  const { nativeDockAreaTurn, nativeDockStops } = load("./app-icon-colors");
  assert.equal(nativeDockAreaTurn("Übungen"), -160);
  assert.equal(nativeDockAreaTurn("Nexus"), 45);
  assert.equal(nativeDockAreaTurn("Health"), -70);
  assert.equal(nativeDockAreaTurn("Spiele"), 95);
  assert.equal(nativeDockAreaTurn("Apps"), 0);
  for (const lightMode of [true, false]) {
    assert.deepEqual(nativeDockStops("Übungen", lightMode), nativeDockStops("Training", lightMode));
    assert.notDeepEqual(nativeDockStops("Nexus", lightMode), nativeDockStops("Apps", lightMode));
    assert.notDeepEqual(
      nativeDockStops("Training", lightMode),
      nativeDockStops("Health", lightMode),
    );
  }
  assert.equal(catalog.nativeTools.length, 42);
  assert.equal(new Set(catalog.nativeTools.map((t) => t.id)).size, 42);
  assert.equal(catalog.nativeToolGroups.length, 6);
  assert.deepEqual(
    catalog.nativeTools
      .filter((t) => catalog.supportedTool(t.id))
      .map((t) => t.id)
      .sort(),
    [
      "arcade",
      "board",
      "body",
      "boss",
      "capsule",
      "capture",
      "cards",
      "check",
      "clip",
      "collections",
      "countdown",
      "diary",
      "duel",
      "food",
      "freetime",
      "grades",
      "image",
      "inbox",
      "life",
      "max",
      "metronome",
      "muscles",
      "pdf",
      "plates",
      "privacy",
      "prompts",
      "qr",
      "race",
      "recipes",
      "score",
      "search",
      "shopping",
      "shortcuts",
      "sleepfit",
      "spaces",
      "study",
      "today",
      "travel",
      "universe",
      "warmup",
      "wheel",
      "world",
    ],
  );
  assert.equal(catalog.nativeTool("sleepfit").dialogTurn, -70);
  assert.equal(catalog.nativeTool("body").dialogTurn, -70);
  assert.equal(catalog.nativeTool("sleepfit").turn, 0);
  assert.equal(catalog.nativeTool("max").dialogTurn, 0);
  assert.equal(catalog.nativeTool("world").dialogTurn, 90);
  assert.equal(catalog.nativeTool("inbox").dialogTurn, 180);
  assert.equal(catalog.nativeTool("max").status, "partial");
  assert.equal(catalog.nativeTool("pdf").status, "partial");
  assert.equal(catalog.nativeTool("__proto__"), null);
  assert(catalog.searchNativeTools("hantel").some((t) => t.id === "plates"));
  assert(catalog.searchNativeTools("woerter zaehlen").some((t) => t.id === "clip"));
  assert.equal(catalog.searchNativeTools("ganzunbekannt42").length, 0);
  assert.deepEqual(catalog.toggleToolFavorite([], "__proto__"), []);
  assert.deepEqual(catalog.toggleToolFavorite([], "plates"), ["plates"]);
  assert.deepEqual(catalog.toggleToolFavorite(["plates"], "plates"), []);
  assert.deepEqual(catalog.rememberNativeTool(["plates", "warmup"], "warmup"), [
    "warmup",
    "plates",
  ]);
  let log = [];
  for (const mode of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      light = mode;
      dimensions = { width, height: 800, fontScale: 1 };
      const props = {
        query: "",
        change: (v) => log.push(v),
        editing: false,
        edit: () => {},
        favorites: [],
        recent: [],
        ready: true,
        open: (id) => log.push(id),
        toggle: () => {},
        back: () => {},
        error: "",
      };
      const tree = render(ToolsCatalogView, props),
        s = text(tree);
      for (const label of [
        "Werkzeuge",
        "Werkzeuge im Web-Katalog",
        "Training und Körper",
        "Maximalkraft",
        "Hantelscheiben",
        "PDF-Studio",
        "Freie Zeit",
        "Zwischenablage",
      ])
        assert(s.includes(label), label);
      press(tree, "Alo Universum, Teilfunktion verfügbar");
      assert.equal(log.pop(), "universe");
      reset();
      let visits = 0,
        spaceVisits = 0,
        live = true;
      const toolRoot = render(load("./NativeToolsApp").NativeToolsApp, {
        uid: "alice",
        account: { owner: "alice", epoch: 1, current: () => live },
        routeCurrent: () => true,
        openUniverse: () => visits++,
        openSpaces: () => spaceVisits++,
      });
      press(toolRoot, "Alo Universum, Teilfunktion verfügbar");
      press(toolRoot, "Spaces, Teilfunktion verfügbar");
      live = false;
      press(toolRoot, "Spaces, Teilfunktion verfügbar");
      assert.equal(spaceVisits, 1);
      press(toolRoot, "Alo Universum, Teilfunktion verfügbar");
      assert.equal(visits, 1);
      press(tree, "Hantelscheiben");
      assert.equal(log.pop(), "plates");
      const pdf = nodes(
        tree,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel?.startsWith("PDF-Studio"),
      )[0];
      assert(!pdf.props.disabled);
      press(tree, "PDF-Studio, Teilfunktion verfügbar");
      assert.equal(log.pop(), "pdf");
      const free = nodes(
        tree,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel?.startsWith("Freie Zeit"),
      )[0];
      assert(!free.props.disabled);
      press(tree, "Freie Zeit, Teilfunktion verfügbar");
      assert.equal(log.pop(), "freetime");
      const filtered = render(ToolsCatalogView, { ...props, query: "hantel" });
      assert(text(filtered).includes("Hantelscheiben"));
      assert(!text(filtered).includes("PDF-Studio"));
      for (const query of ["Umfang", "Zeit", "PDF", "keintreffer123xyz"]) {
        const matches = catalog.searchNativeTools(query);
        const result = render(ToolsCatalogView, {
          ...props,
          query,
          favorites: ["max", "body"],
          recent: ["body", "pdf"],
        });
        const headings = nodes(
          result,
          (n) => n.type === "Text" && n.props.accessibilityRole === "header",
        ).map(text);
        const groups = catalog.nativeToolGroups
          .filter((g) => g.tools.some((t) => matches.some((m) => m.id === t.id)))
          .map((g) => g.label);
        assert.deepEqual(headings, ["Werkzeuge", ...groups], "original Web groups in search");
        const rendered = text(result);
        assert(rendered.includes(matches.length + " Treffer"));
        assert(!rendered.includes("Werkzeuge im Web-Katalog"));
        assert(!rendered.includes("Suchergebnisse"));
        for (const entry of matches) {
          const label =
            entry.label + (entry.status === "partial" ? ", Teilfunktion verfügbar" : "");
          const rows = nodes(
            result,
            (n) => n.type === "Pressable" && n.props.accessibilityLabel === label,
          );
          assert.equal(rows.length, 1, entry.id);
          const style = rows[0].props.style({ pressed: false });
          assert.equal(style.minHeight, 64);
          assert.equal(style.flexDirection, "row");
          const icons = nodes(rows[0], (n) => n.type === "LinearGradient");
          assert.equal(icons[0].props.style.width, 38);
          assert.equal(icons[0].props.style.height, 38);
          assert.equal(rows[0].props.disabled, false);
        }
        if (matches.length) {
          const first = matches[0];
          press(
            result,
            first.label + (first.status === "partial" ? ", Teilfunktion verfügbar" : ""),
          );
          assert.equal(log.pop(), first.id);
          press(result, "Suche löschen");
        } else {
          assert(rendered.includes("Keine passenden Werkzeuge."));
          press(result, "Alle anzeigen");
        }
        assert.equal(log.pop(), "");
      }
      reset();
      const tone = nativeToolColors(0, light);
      let tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("70 kg"));
      const tones = nativeToolColors(0, light);
      const gradient = nodes(tool, (n) => n.type === "LinearGradient")[0];
      assert.deepEqual(gradient.props.colors, tones.result);
      assert.equal(tones.result[0], tones.soft);
      assert.notEqual(tones.result[0], tones.result[1]);
      press(tool, "Übung auswählen");
      tool = render(StrengthPanel, { tone });
      press(tool, "Kniebeuge");
      tool = render(StrengthPanel, { tone });
      assert.equal(
        nodes(tool, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Übung")[0]
          .props.value,
        "Kniebeuge",
      );
      press(tool, "Mit deinem Körpergewicht vergleichen");
      tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("tatsächliches Körpergewicht"));
      assert(!text(tool).includes("Gold ab etwa"));
      field(tool, "Dein Körpergewicht", "70");
      tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("Silber"));
      assert(text(tool).includes("Gold ab etwa 105 kg"));
      field(tool, "Übung", "Bankdrücken");
      tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("Gold"));
      assert(text(tool).includes("Platin ab etwa 105 kg"));
      field(tool, "Dein Körpergewicht", "24");
      tool = render(StrengthPanel, { tone });
      assert(!text(tool).includes("Platin ab etwa"));
      field(tool, "Übung", "individuelle Übung");
      tool = render(StrengthPanel, { tone });
      assert(!text(tool).includes("Dein Körpergewicht"));
      field(tool, "Gewicht", "100");
      field(tool, "Wiederholungen", "5");
      tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("116,5 kg"));
      field(tool, "Wiederholungen", "13");
      assert(text(render(StrengthPanel, { tone })).includes("1–12 Wiederholungen"));
      reset();
      let closed = 0;
      const modalProps = {
        tool: catalog.nativeTool("max"),
        uid: "synthetic",
        current: () => true,
        close: () => closed++,
      };
      const modal = render(ToolModal, modalProps);
      const avoid = nodes(modal, (n) => n.type === "KeyboardAvoidingView")[0],
        frame = nodes(modal, (n) => n.type === "View" && n.props.accessibilityViewIsModal)[0];
      assert.equal(avoid.props.style.justifyContent, width < 640 ? "flex-end" : "center");
      assert.equal(frame.props.style.borderBottomLeftRadius, width < 640 ? 0 : undefined);
      assert.equal(nodes(modal, (n) => n.type === "Modal")[0].props.animationType, "none");
      avoid.props.onLayout({ nativeEvent: { layout: { height: 736 } } });
      let measured = render(ToolModal, modalProps);
      assert.equal(
        nodes(measured, (n) => n.type === "View" && n.props.accessibilityViewIsModal)[0].props.style
          .maxHeight,
        nativeToolDialogMaxHeight(dimensions.height, 736, false),
      );
      nodes(measured, (n) => n.type === "KeyboardAvoidingView")[0].props.onLayout({
        nativeEvent: { layout: { height: 330 } },
      });
      measured = render(ToolModal, modalProps);
      assert.equal(
        nodes(measured, (n) => n.type === "View" && n.props.accessibilityViewIsModal)[0].props.style
          .maxHeight,
        nativeToolDialogMaxHeight(dimensions.height, 330, false),
      );
      const roundClose = nodes(
        measured,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Werkzeug schließen",
      )[0];
      const closeStyle = roundClose.props.style({ pressed: false });
      assert.equal(closeStyle.width, 44);
      assert.equal(closeStyle.height, 44);
      assert.equal(closeStyle.borderRadius, 22);
      assert.equal(closeStyle.overflow, "hidden");
      assert.equal(closeStyle.backgroundColor, mode ? "#e9e9ea" : "#080809");
      assert.equal(closeStyle.marginTop, width < 640 ? -12 : -14);
      assert.equal(closeStyle.marginRight, -10);
      assert.equal(roundClose.props.android_ripple.borderless, false);
      press(measured, "Werkzeug schließen");
      assert.equal(closed, 1);
      for (const id of [
        "travel",
        "inbox",
        "board",
        "study",
        "collections",
        "shortcuts",
        "today",
        "pdf",
      ]) {
        reset();
        const studioModal = render(ToolModal, { ...modalProps, tool: catalog.nativeTool(id) });
        assert.equal(nodes(studioModal, (n) => n.type === "Modal")[0].props.transparent, false);
        assert.equal(
          nodes(studioModal, (n) => n.type === "View" && n.props.accessibilityViewIsModal)[0].props
            .style.maxHeight,
          "100%",
        );
        if (id === "board") {
          const header = nodes(
            studioModal,
            (n) =>
              n.type === "Text" &&
              n.props.accessibilityRole === "header" &&
              text(n) === "Whiteboard",
          )[0];
          assert(header);
          assert.equal(header.props.style.textAlign, "center");
          assert.equal(
            nodes(studioModal, (n) => n.type === "View" && n.props.accessibilityViewIsModal)[0]
              .props.style.backgroundColor,
            light ? "#ffffff" : "#000",
          );
          assert(
            nodes(
              studioModal,
              (n) =>
                n.type === "ScrollView" && n.props.contentContainerStyle?.paddingHorizontal === 16,
            ).length,
          );
          assert(
            !text(studioModal).includes("Skizzen und Textnotizen"),
            "page header does not repeat the catalog subtitle",
          );
          await new Promise((resolve) => setImmediate(resolve));
          // Existing isolated vault read completes before testing close.
          const boardAlerts = [];
          native.Alert = { alert: (...args) => boardAlerts.push(args) };
          let boardCurrent = true;
          const boardProps = {
            ...modalProps,
            tool: catalog.nativeTool("board"),
            current: () => boardCurrent,
          };
          let board = render(ToolModal, boardProps);
          const previousClose = closed;
          const previousAlerts = boardAlerts.length;
          press(board, "Werkzeug schließen");
          assert.equal(closed, previousClose + 1, "empty board closes directly");
          field(board, "Titel", "Ungespeichert");
          board = render(ToolModal, boardProps);
          press(board, "Werkzeug schließen");
          assert.equal(closed, previousClose + 1);
          assert.equal(boardAlerts.length, previousAlerts + 1);
          nodes(board, (n) => n.type === "Modal")[0].props.onRequestClose();
          assert.equal(boardAlerts.length, previousAlerts + 1, "no duplicate prompt");
          boardAlerts.at(-1)[2][0].onPress();
          board = render(ToolModal, boardProps);
          assert.equal(
            nodes(board, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Titel")[0]
              .props.value,
            "Ungespeichert",
          );
          nodes(board, (n) => n.type === "Modal")[0].props.onRequestClose();
          boardAlerts.at(-1)[2][1].onPress();
          assert.equal(closed, previousClose + 2, "explicit discard closes");
          boardAlerts.at(-1)[2][1].onPress();
          assert.equal(closed, previousClose + 2, "stale confirmation cannot close twice");
          nodes(board, (n) => n.type === "Modal")[0].props.onRequestClose();
          boardCurrent = false;
          boardAlerts.at(-1)[2][1].onPress();
          assert.equal(closed, previousClose + 2, "revoked account cannot close a new route");
          delete native.Alert;
        }
      }
      reset();
      const sleepModal = render(ToolModal, { ...modalProps, tool: catalog.nativeTool("sleepfit") });
      const healthDialogTone = nativeToolColors(-70, mode);
      assert(
        nodes(
          sleepModal,
          (n) =>
            n.type === "View" &&
            n.props.style?.width === 46 &&
            n.props.style?.backgroundColor === healthDialogTone.soft,
        ).length === 1,
      );
      reset();
      tool = render(PlatesPanel, { tone, uid: "synthetic", current: () => true });
      assert(text(tool).includes("1 × 20 kg"));
      field(tool, "Zielgewicht", "101");
      tool = render(PlatesPanel, { tone, uid: "synthetic", current: () => true });
      assert(text(tool).includes("es fehlen"));
    }
  reset();
  dimensions = { width: 320, height: 640, fontScale: 1.5 };
  let large = render(StrengthPanel, { tone: nativeToolColors(0, false) });
  press(large, "Mit deinem Körpergewicht vergleichen");
  large = render(StrengthPanel, { tone: nativeToolColors(0, false) });
  field(large, "Dein Körpergewicht", "70");
  field(large, "Übung", "Klimmzug");
  field(large, "Gewicht", "10");
  field(large, "Wiederholungen", "1");
  large = render(StrengthPanel, { tone: nativeToolColors(0, false) });
  assert(text(large).includes("Bronze"));
  assert(text(large).includes("Silber ab etwa 12,5 kg"));
  assert(text(large).includes("zusätzlich trägst"));
  field(large, "Gewicht", "1000");
  large = render(StrengthPanel, { tone: nativeToolColors(0, false) });
  assert(text(large).includes("kein Kraft-Rang berechenbar"));
  reset();
  dimensions = { width: 390, height: 800, fontScale: 1 };
  let tone = nativeToolColors(0, false),
    current = true;
  let tool = render(ClipboardPanel, { tone, current: () => current });
  field(tool, "Text einfügen", " a   b ");
  tool = render(ClipboardPanel, { tone, current: () => current });
  press(tool, "Leerzeichen bereinigen");
  tool = render(ClipboardPanel, { tone, current: () => current });
  assert(text(tool).includes("2 Wörter"));
  press(tool, "Kopieren");
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(copied, ["a b"]);
  tool = render(ClipboardPanel, { tone, current: () => current });
  assert(text(tool).includes("Kopiert."));
  press(tool, "Sofort löschen");
  assert.equal(
    nodes(
      render(ClipboardPanel, { tone, current: () => current }),
      (n) => n.type === "TextInput",
    )[0].props.value,
    "",
  );
  // Fake clock tests exercise the actual warmup component; no real timer/hardware.
  reset();
  const prev = { now: Date.now, set: global.setInterval, clear: global.clearInterval };
  let now = 1000,
    tick;
  Date.now = () => now;
  global.setInterval = (fn) => {
    tick = fn;
    return 1;
  };
  global.clearInterval = () => {};
  try {
    tool = render(WarmupPanel, { tone, current: () => current });
    assert(text(tool).includes("Bewegungen"));
    press(tool, "Los");
    tool = render(WarmupPanel, { tone, current: () => current });
    assert(text(tool).includes("Auf der Stelle laufen"));
    assert(text(tool).includes("Pause"));
    now += 10000;
    tick();
    tool = render(WarmupPanel, { tone, current: () => current });
    assert(text(tool).includes("50"));
    press(tool, "Pause");
    const stale = tick;
    tool = render(WarmupPanel, { tone, current: () => current });
    now += 100000;
    stale();
    assert(text(render(WarmupPanel, { tone, current: () => current })).includes("Weiter"));
    tool = render(WarmupPanel, { tone, current: () => current });
    press(tool, "Weiter");
    tool = render(WarmupPanel, { tone, current: () => current });
    now += 51000;
    tick();
    tool = render(WarmupPanel, { tone, current: () => current });
    assert(text(tool).includes("Arme kreisen"));
    appListener("background");
    tool = render(WarmupPanel, { tone, current: () => current });
    assert(text(tool).includes("Weiter"));
  } finally {
    reset();
    Date.now = prev.now;
    global.setInterval = prev.set;
    global.clearInterval = prev.clear;
  }
  // Actual daily panels and serialized device storage, with synthetic owners only.
  const { ShoppingPanel, CountdownPanel, RecipePanel } = load("./NativeDailyToolPanels");
  const daily = load("./native-daily-tools");
  const scope = { tone, uid: "synthetic-daily", current: () => true };
  for (const mode of [false, true])
    for (const width of [320, 390, 768]) {
      light = mode;
      dimensions = { width, height: 800, fontScale: 1.3 };
      const props = {
        ...scope,
        tone: nativeToolColors(130, light),
        uid: "layout-" + width + "-" + mode,
      };
      reset();
      assert(text(render(ShoppingPanel, props)).includes("Gerätedaten werden geladen"));
      reset();
      assert(text(render(CountdownPanel, props)).includes("Countdown hinzufügen"));
      reset();
      assert(text(render(RecipePanel, props)).includes("Portionen umrechnen"));
    }
  light = false;
  dimensions = { width: 390, height: 800, fontScale: 1 };

  const settle = () => new Promise((resolve) => setImmediate(resolve));
  reset();
  tool = render(ShoppingPanel, scope);
  await settle();
  tool = render(ShoppingPanel, scope);
  field(tool, "Was fehlt?", "Milch, 6 Eier und Brot");
  tool = render(ShoppingPanel, scope);
  press(tool, "Hinzufügen");
  await settle();
  tool = render(ShoppingPanel, scope);
  assert(text(tool).includes("Kühlregal") && text(tool).includes("Brot & Gebäck"));
  press(tool, "Milch");
  await settle();
  tool = render(ShoppingPanel, scope);
  assert(text(tool).includes("Im Wagen"));
  press(tool, "Einkauf abschließen");
  await settle();
  tool = render(ShoppingPanel, scope);
  assert(!text(tool).includes("Milch"));
  press(tool, "Rückgängig");
  await settle();
  tool = render(ShoppingPanel, scope);
  assert(text(tool).includes("Milch"));
  reset();
  tool = render(ShoppingPanel, scope);
  await settle();
  assert(text(render(ShoppingPanel, scope)).includes("Milch"));
  reset();
  tool = render(ShoppingPanel, { ...scope, uid: "other-daily" });
  await settle();
  assert(!text(render(ShoppingPanel, { ...scope, uid: "other-daily" })).includes("Milch"));
  reset();
  tool = render(CountdownPanel, scope);
  await settle();
  tool = render(CountdownPanel, scope);
  field(tool, "Name des Countdowns", "Ferien");
  field(tool, "Datum (JJJJ-MM-TT)", "2028-02-30");
  tool = render(CountdownPanel, scope);
  assert(text(tool).includes("gültiges Datum"));
  field(tool, "Datum (JJJJ-MM-TT)", "2028-02-29");
  tool = render(CountdownPanel, scope);
  press(tool, "Countdown hinzufügen");
  await settle();
  tool = render(CountdownPanel, scope);
  assert(text(tool).includes("29.02.2028"));
  press(tool, "Ferien entfernen");
  await settle();
  tool = render(CountdownPanel, scope);
  assert(!text(tool).includes("29.02.2028"));
  press(tool, "Rückgängig");
  await settle();
  tool = render(CountdownPanel, scope);
  assert(text(tool).includes("29.02.2028"));
  reset();
  tool = render(RecipePanel, scope);
  field(tool, "Zutaten", "200 g Reis\n1 Paprika");
  tool = render(RecipePanel, scope);
  assert(text(tool).includes("400 g Reis") && text(tool).includes("2 Paprika"));
  field(tool, "Zielportionen", "0");
  tool = render(RecipePanel, scope);
  assert(!text(tool).includes("400 g Reis"));
  await settle();
  tool = render(RecipePanel, scope);
  field(tool, "Rezept", "Reispfanne");
  field(tool, "Zielportionen", "3");
  field(tool, "Zutaten", "200 g Reis\n1 Paprika\n1,5 kg Äpfel und Birnen");
  field(tool, "Zubereitung", "Alles anbraten");
  tool = render(RecipePanel, scope);
  press(tool, "Rezept speichern");
  await settle();
  tool = render(RecipePanel, scope);
  assert(text(tool).includes("Reispfanne") && text(tool).includes("300 g Reis"));
  assert(text(tool).includes("2,25 kg Äpfel und Birnen"));
  assert(text(tool).includes("Alles anbraten"));
  press(tool, "Reispfanne auf die Einkaufsliste");
  await settle();
  tool = render(RecipePanel, scope);
  assert(text(tool).includes("Zutaten stehen auf deiner Einkaufsliste."));
  press(tool, "Reispfanne auf die Einkaufsliste");
  await settle();
  const cookbookStore = load("./native-daily-store").nativeDailyStore;
  const cookbook = await cookbookStore.read(scope.uid, "recipes", scope.current);
  assert.equal(cookbook.length, 1);
  const recipeShopping = await cookbookStore.read(scope.uid, "shopping", scope.current);
  assert(recipeShopping.some((r) => r.name === "2,25 kg Äpfel und Birnen" && !r.done));
  assert.equal(recipeShopping.filter((r) => r.name === "300 g Reis").length, 1);
  assert(recipeShopping.some((r) => r.name === "Milch"));
  assert.deepEqual(await cookbookStore.read("other-daily", "recipes", scope.current), []);
  reset();
  tool = render(RecipePanel, scope);
  await settle();
  tool = render(RecipePanel, scope);
  assert(text(tool).includes("200 g Reis") && text(tool).includes("Reispfanne"));
  press(tool, "Reispfanne entfernen");
  await settle();
  tool = render(RecipePanel, scope);
  assert.deepEqual(await cookbookStore.read(scope.uid, "recipes", scope.current), []);
  press(tool, "Rückgängig");
  await settle();
  assert.deepEqual(await cookbookStore.read(scope.uid, "recipes", scope.current), cookbook);
  const recipeLogic = load("./native-recipe");
  assert(!recipeLogic.validRecipes([{ ...cookbook[0], raw: "" }]));
  assert(!recipeLogic.validRecipes([{ ...cookbook[0], method: "bad\u0000" }]));
  assert(!recipeLogic.validRecipes([cookbook[0], cookbook[0]]));
  const reopen = recipeLogic.recipeToShopping([{ name: "200 G REIS", done: true }], cookbook[0], 2);
  assert.deepEqual(reopen[0], { name: "200 G REIS", done: false });
  const full = Array.from({ length: 25 }, (_, i) => ({ name: "Artikel " + i, done: false }));
  assert.throws(() => recipeLogic.recipeToShopping(full, cookbook[0], 2), /25 Artikel/);
  assert.equal(full.length, 25);
  assert.equal(daily.daysUntil("2027-03-29", "2027-03-27"), 2);
  assert.equal(daily.validDay("2027-02-29"), false);
  for (const code of [0, 1, 31, 127])
    assert.equal(
      daily.validShopping([{ name: "A" + String.fromCharCode(code) + "B", done: false }]),
      false,
    );
  assert.equal(daily.validShopping([{ name: "Äpfel", done: false }]), true);
  assert.deepEqual(
    daily
      .sortedCountdowns(
        [
          { title: "gestern", date: "2027-01-01" },
          { title: "morgen", date: "2027-01-03" },
        ],
        "2027-01-02",
      )
      .map((r) => r.title),
    ["morgen", "gestern"],
  );
  const store = daily.createNativeDailyStore(dailyVault),
    ok = () => true;
  await Promise.all([
    store.change("queue-owner", "shopping", ok, (r) => daily.addShopping(r, "Milch")),
    store.change("queue-owner", "shopping", ok, (r) => daily.addShopping(r, "Brot")),
  ]);
  assert.equal((await store.read("queue-owner", "shopping", ok)).length, 2);
  await assert.rejects(
    store.change(
      "queue-owner",
      "shopping",
      () => false,
      (r) => daily.addShopping(r, "Kakao"),
    ),
    /gewechselt/,
  );
  assert.equal((await store.read("queue-owner", "shopping", ok)).length, 2);
  assert.deepEqual(await store.read("separate-owner", "shopping", ok), []);
  storage.set("tools.daily.shopping.broken-owner", "{invalid");
  await assert.rejects(
    store.change("broken-owner", "shopping", ok, (r) => daily.addShopping(r, "Brot")),
  );
  assert.equal(storage.get("tools.daily.shopping.broken-owner"), "{invalid");
  let release,
    active = true,
    entered = false,
    writes = 0;
  const delayed = daily.createNativeDailyStore({
    getItemAsync: async () => {
      entered = true;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
    setItemAsync: async () => {
      writes++;
    },
  });
  const pendingWrite = delayed.change(
    "late-owner",
    "shopping",
    () => active,
    (r) => daily.addShopping(r, "Kakao"),
  );
  await settle();
  assert(entered);
  active = false;
  release(null);
  await assert.rejects(pendingWrite, /gewechselt/);
  assert.equal(writes, 0);
  const lost = daily.createNativeDailyStore({
    getItemAsync: async () => null,
    setItemAsync: async () => {},
  });
  await assert.rejects(
    lost.change(
      "lost-owner",
      "shopping",
      () => true,
      (rows) => daily.addShopping(rows, "Brot"),
    ),
    /nicht bestätigt/,
  );

  reset();
  {
    const { ScorePanel } = load("./NativeScorePanel");
    const { validScores, createScore, editScore, parseScorePoints } = load("./native-score");
    const { scoreboard } = load("./studio-score");
    const id = "00000000-0000-4000-8000-000000000123";
    const game = createScore(id, "2027-01-02T00:00:00.000Z", "Ada\nBea");
    assert.deepEqual(
      scoreboard(game.names, [
        [2, -3],
        [4, 10],
      ]),
      [
        { name: "Bea", total: 7 },
        { name: "Ada", total: 6 },
      ],
    );
    assert.throws(() => createScore(id, game.created, "Ada\nada"));
    assert.deepEqual(parseScorePoints(["-3", "0", "+5"]), [-3, 0, 5]);
    assert.equal(parseScorePoints(["1.2"]), null);
    assert.equal(parseScorePoints(["100000"]), null);
    assert.equal(parseScorePoints([""]), null);
    assert(!validScores([{ ...game, rounds: [[1]] }]));
    assert(!validScores([game, game]));
    assert(!validScores([{ ...game, rounds: Array(41).fill([0, 0]) }]));
    await store.change("score-owner", "score", ok, () => [game]);
    const next = { ...game, rounds: [[2, -3]] };
    await store.change("score-owner", "score", ok, (rows) => editScore(rows, game, next));
    await assert.rejects(
      store.change("score-owner", "score", ok, (rows) => editScore(rows, game, null)),
      /inzwischen/,
    );
    assert.deepEqual(await store.read("score-owner", "score", ok), [next]);
    assert.deepEqual(await store.read("other-score", "score", ok), []);
    const scoreProps = { ...scope, uid: "score-ui", tone: nativeToolColors(130, false) };
    reset();
    let score = render(ScorePanel, scoreProps);
    await settle();
    score = render(ScorePanel, scoreProps);
    field(score, "Wer spielt mit?", "Ada\nBea");
    score = render(ScorePanel, scoreProps);
    press(score, "Partie starten");
    await settle();
    score = render(ScorePanel, scoreProps);
    assert(text(score).includes("Runde 1"));
    field(score, "Ada Punkte", "5");
    field(score, "Bea Punkte", "-2");
    score = render(ScorePanel, scoreProps);
    press(score, "Runde werten");
    await settle();
    score = render(ScorePanel, scoreProps);
    assert(text(score).includes("Runde 2"));
    assert.deepEqual((await store.read("score-ui", "score", ok))[0].rounds, [[5, -2]]);
    press(score, "Letzte Runde zurücknehmen");
    await settle();
    score = render(ScorePanel, scoreProps);
    assert(text(score).includes("Runde 1"));
    press(score, "Rückgängig");
    await settle();
    score = render(ScorePanel, scoreProps);
    assert(text(score).includes("Runde 2"));
    press(score, "Partie löschen");
    await settle();
    score = render(ScorePanel, scoreProps);
    assert.deepEqual(await store.read("score-ui", "score", ok), []);
    press(score, "Rückgängig");
    await settle();
    assert.deepEqual((await store.read("score-ui", "score", ok))[0].rounds, [[5, -2]]);
    reset();
    for (const l of [false, true])
      for (const w of [320, 390, 768]) {
        light = l;
        dimensions = { width: w, height: 800, fontScale: 1.3 };
        reset();
        const p = { ...scoreProps, uid: "score-" + l + "-" + w, tone: nativeToolColors(130, l) };
        const tree = render(ScorePanel, p);
        assert(text(tree).includes("Neue Partie") && text(tree).includes("Zählt nicht für XP"));
      }
    reset();
    light = false;
    dimensions = { width: 390, height: 800, fontScale: 1 };
  }
  const { GradesPanel, CardsPanel, RacePanel } = load("./NativeSchoolToolPanels");
  for (const lightMode of [false, true])
    for (const width of [320, 390, 768]) {
      light = lightMode;
      dimensions = { width, height: 800, fontScale: 1.3 };
      const props = {
        ...scope,
        tone: nativeToolColors(60, light),
        uid: "school-layout-" + width + "-" + lightMode,
      };
      reset();
      assert(text(render(GradesPanel, props)).includes("Bewertung"));
      reset();
      assert(text(render(CardsPanel, props)).includes("Deine Notizen"));
      reset();
      assert(text(render(RacePanel, props)).includes("Achtmal"));
    }
  light = false;
  dimensions = { width: 390, height: 800, fontScale: 1 };
  const school = { ...scope, uid: "school-owner", tone: nativeToolColors(60, false) };
  reset();
  tool = render(GradesPanel, school);
  await settle();
  tool = render(GradesPanel, school);
  field(tool, "Fach", "Mathe");
  field(tool, "Note", "2+");
  tool = render(GradesPanel, school);
  press(tool, "Doppelt");
  tool = render(GradesPanel, school);
  press(tool, "Note eintragen");
  await settle();
  tool = render(GradesPanel, school);
  assert(text(tool).includes("1,75"));
  press(tool, "Mathe, Durchschnitt 1,75");
  tool = render(GradesPanel, school);
  field(tool, "Note", "3");
  tool = render(GradesPanel, school);
  press(tool, "Einfach");
  tool = render(GradesPanel, school);
  press(tool, "Note eintragen");
  await settle();
  tool = render(GradesPanel, school);
  assert(text(tool).includes("2,17"));
  field(tool, "Gewünschter Durchschnitt", "2,0");
  tool = render(GradesPanel, school);
  assert(text(tool).includes("Du brauchst eine 1,5 oder besser."));
  reset();
  tool = render(GradesPanel, { ...school, uid: "other-school" });
  await settle();
  assert(!text(render(GradesPanel, { ...school, uid: "other-school" })).includes("2,17"));
  reset();
  tool = render(CardsPanel, school);
  await settle();
  tool = render(CardsPanel, school);
  field(
    tool,
    "Notizen je Zeile",
    "Hauptstadt von Peru = Lima\nPhotosynthese: Zucker aus Licht\nnicht erkannt",
  );
  tool = render(CardsPanel, school);
  assert(
    text(tool).includes("Vorschau · 2 Karten") && text(tool).includes("1 Zeile nicht erkannt"),
  );
  field(tool, "Stapel", "Erdkunde");
  tool = render(CardsPanel, school);
  press(tool, "Karten speichern");
  await settle();
  tool = render(CardsPanel, school);
  assert(text(tool).includes("Gespeicherte Lernkarten"));
  assert(!text(tool).includes("Lima"));
  press(tool, "Antwort zeigen");
  tool = render(CardsPanel, school);
  assert(text(tool).includes("Lima"));
  press(tool, "Nächste Karte");
  tool = render(CardsPanel, school);
  assert(text(tool).includes("Photosynthese") && !text(tool).includes("Zucker aus Licht"));
  press(tool, "Karte entfernen");
  await settle();
  tool = render(CardsPanel, school);
  assert(!text(tool).includes("Photosynthese"));
  press(tool, "Rückgängig");
  await settle();
  tool = render(CardsPanel, school);
  assert(text(tool).includes("2 Karten"));
  reset();
  tool = render(CardsPanel, { ...school, uid: "other-school" });
  await settle();
  assert(
    !text(render(CardsPanel, { ...school, uid: "other-school" })).includes(
      "Gespeicherte Lernkarten",
    ),
  );
  reset();
  await assert.rejects(
    store.change("school-owner", "grades", ok, (rows) => [
      ...rows,
      {
        id: "00000000-0000-4000-8000-000000005555",
        subject: "Bio",
        date: "2027-01-01",
        value: 12,
        weight: 1,
        system: "points",
      },
    ]),
  );
  const raceScope = { ...school, uid: "race-school" };
  reset();
  tool = render(RacePanel, raceScope);
  await settle();
  tool = render(RacePanel, raceScope);
  const timeBefore = { now: Date.now, set: global.setInterval, clear: global.clearInterval };
  let raceNow = 10000;
  Date.now = () => raceNow;
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  try {
    press(tool, "Starten");
    tool = render(RacePanel, raceScope);
    assert(text(tool).includes("Abschnitt 1 von 16"));
    const stale = nodes(
      tool,
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Abschnitt beendet",
    )[0].props.onPress;
    for (let i = 0; i < 16; i++) {
      raceNow += 2000;
      tool = render(RacePanel, raceScope);
      press(tool, i === 15 ? "Ziel erreicht" : "Abschnitt beendet");
      if (i === 0) {
        stale();
        assert(text(render(RacePanel, raceScope)).includes("Abschnitt 2 von 16"));
      }
    }
    tool = render(RacePanel, raceScope);
    assert(
      text(tool).includes("0:32") &&
        text(tool).includes("Laufen 0:16") &&
        text(tool).includes("Stationen 0:16"),
    );
    press(tool, "Zeit speichern");
    await settle();
    tool = render(RacePanel, raceScope);
    assert(text(tool).includes("Zeit gespeichert.") && text(tool).includes("0:32"));
    reset();
    tool = render(RacePanel, raceScope);
    await settle();
    assert(text(render(RacePanel, raceScope)).includes("0:32"));
    reset();
    tool = render(RacePanel, { ...raceScope, uid: "other-race" });
    await settle();
    assert(!text(render(RacePanel, { ...raceScope, uid: "other-race" })).includes("0:32"));
  } finally {
    reset();
    Date.now = timeBefore.now;
    global.setInterval = timeBefore.set;
    global.clearInterval = timeBefore.clear;
  }
  const { runNativeMiraTurn, nativeMiraTurnMessages } = load("./mira-local-turn");
  const { runNativeMiraDailyAction } = load("./native-mira-daily-action"),
    shared = load("./native-daily-store").nativeDailyStore;
  let providerCalls = 0,
    sessionLive = true;
  const account = { owner: "mira-tools-owner", epoch: 1, current: () => sessionLive },
    controller = new AbortController();
  const runMira = (content, history = []) =>
    runNativeMiraTurn({
      account,
      expectedOwner: account.owner,
      signal: controller.signal,
      content,
      history,
      provider: async (_text, past) => {
        providerCalls++;
        assert.deepEqual(past, []);
        return "synthetic ordinary reply";
      },
      localAction: (command, input, current) =>
        runNativeMiraDailyAction({
          command,
          input,
          current,
          owner: account.owner,
          store: shared,
          makeId: cache["expo-crypto"].randomUUID,
          today: () => "2027-01-01",
        }),
    });
  const result = await runMira("Einkaufsliste hinzufügen: Milch, Brot");
  assert(result.local && result.reply.includes("• Milch") && result.reply.includes("• Brot"));
  assert(nativeMiraTurnMessages(result).every((m) => m.localTool === true));
  assert.equal((await shared.read(account.owner, "shopping", () => true)).length, 2);
  assert((await runMira("Einkaufsliste hinzufügen: Milch")).reply.includes("bereits"));
  assert((await runMira("Einkaufsliste hinzufügen")).reply.includes("Keine KI-Anfrage"));
  assert(
    (await runMira("Countdown hinzufügen: 2027-01-03 | Ferien")).reply.includes("hinzugefügt"),
  );
  assert((await runMira("Countdowns anzeigen")).reply.includes("2 Tage"));
  assert(
    (await runMira("Countdown hinzufügen: 2027-02-29 | Ungültig")).reply.includes("Schreibe:"),
  );
  reset();
  const sharedScope = { ...scope, uid: account.owner };
  tool = render(ShoppingPanel, sharedScope);
  await settle();
  tool = render(ShoppingPanel, sharedScope);
  assert(text(tool).includes("Milch"));
  press(tool, "Milch");
  await settle();
  assert((await runMira("Einkaufsliste anzeigen")).reply.includes("Im Wagen:\n• Milch"));
  assert((await runMira("Note eintragen: Mathe | 2+ | doppelt")).reply.includes("Eingetragen"));
  assert((await runMira("Note eintragen: Mathe | 2+ | doppelt")).reply.includes("bereits"));
  assert(
    (await runMira("Punkte eintragen: Mathe | 11 | einfach")).reply.includes(
      "anderes Bewertungssystem",
    ),
  );
  assert((await runMira("Noten anzeigen")).reply.includes("1,75"));
  assert(
    (await runMira("Lernkarten speichern: Test\nHauptstadt von Peru = Lima")).reply.includes(
      "1 Lernkarte",
    ),
  );
  assert((await runMira("Lernkarten anzeigen")).reply.includes("Test: 1"));
  assert((await runMira("Laufzeiten anzeigen")).reply.includes("noch keine"));
  reset();
  tool = render(GradesPanel, sharedScope);
  await settle();
  assert(text(render(GradesPanel, sharedScope)).includes("1,75"));
  reset();
  tool = render(CardsPanel, sharedScope);
  await settle();
  tool = render(CardsPanel, sharedScope);
  assert(text(tool).includes("Hauptstadt von Peru"));
  press(tool, "Antwort zeigen");
  assert(text(render(CardsPanel, sharedScope)).includes("Lima"));
  assert.equal(providerCalls, 0);
  assert.deepEqual(await shared.read("other-owner", "shopping", () => true), []);
  await runMira("Eine normale Frage", nativeMiraTurnMessages(result));
  assert.equal(providerCalls, 1);
  sessionLive = false;
  await assert.rejects(runMira("Einkaufsliste hinzufügen: Kakao"));
  assert.equal(providerCalls, 1);
  assert.equal((await shared.read(account.owner, "shopping", () => true)).length, 2);
  reset();
  {
    const { NativeHealthExtra } = load("./NativeHealthExtra");
    const { localDay } = load("./health-data");
    const day = localDay();
    let liveHealth = true;
    const owner = { owner: "health-owner", epoch: 1, current: () => liveHealth };
    let requested = [],
      readCalls = [],
      checks = [],
      granted = true;
    native.Platform.Version = 34;
    native.PermissionsAndroid = {
      check: async (name) => {
        checks.push(name);
        return granted;
      },
      requestMultiple: async (names) => {
        requested.push(names);
        return Object.fromEntries(names.map((name) => [name, "granted"]));
      },
    };
    native.NativeModules.AloHealth = {
      readExtendedToday: async (ids) => {
        readCalls.push(ids);
        return { day, heart_bpm: 72, distance_m: 2500 };
      },
    };
    const props = { uid: owner.owner, account: owner, day };
    let health = render(NativeHealthExtra, props);
    assert(text(health).includes("Weitere Gesundheitswerte"));
    assert.deepEqual(requested, []);
    press(health, "Durchschnittlicher Puls");
    health = render(NativeHealthExtra, props);
    press(health, "Ausgewählte Werte laden");
    await settle();
    health = render(NativeHealthExtra, props);
    assert(text(health).includes("72 bpm"));
    assert(!text(health).includes("2,5 km"));
    assert.deepEqual(requested, [["android.permission.health.READ_HEART_RATE"]]);
    assert.deepEqual(readCalls, [["HEART_RATE"]]);
    assert.deepEqual(checks, ["android.permission.health.READ_HEART_RATE"]);
    granted = false;
    appListener("active");
    await settle();
    health = render(NativeHealthExtra, props);
    assert(!text(health).includes("72 bpm"));
    assert(text(health).includes("Leserechte fehlen oder wurden entzogen"));
    assert.deepEqual(readCalls, [["HEART_RATE"]], "resume only rechecks OS grant, no read");
    granted = true;
    press(health, "Ausgewählte Werte laden");
    await settle();
    health = render(NativeHealthExtra, props);
    assert(text(health).includes("72 bpm"));
    press(health, "Vorschau ausblenden");
    assert(!text(render(NativeHealthExtra, props)).includes("72 bpm"));
    liveHealth = false;
    assert.equal(render(NativeHealthExtra, props), null);
    reset();
    delete native.Platform.Version;
    delete native.NativeModules.AloHealth;
    delete native.PermissionsAndroid;
  }
  {
    const { localDay } = load("./health-data");
    const day = localDay();
    let liveHealth = true,
      granted = true,
      reads = 0,
      authReads = 0,
      writes = 0,
      updates = 0;
    const owner = { owner: "health-base-owner", epoch: 1, current: () => liveHealth };
    const previousDb = cache["./client"].db;
    cache["./client"].db = {
      auth: {
        getSession: async () => {
          authReads++;
          return { data: { session: { user: { id: owner.owner } } }, error: null };
        },
      },
      from: (table) => {
        assert.equal(table, "health_entries");
        return {
          upsert: (data) => {
            writes++;
            assert.deepEqual(data, {
              user_id: owner.owner,
              day,
              source: "health_connect",
              steps: 1234,
            });
            return { select: () => ({ single: async () => ({ data: { day, steps: 1234 } }) }) };
          },
        };
      },
    };
    native.Platform.Version = 34;
    native.AppState.currentState = "active";
    native.PermissionsAndroid = {
      requestMultiple: async (names) => Object.fromEntries(names.map((name) => [name, "granted"])),
      check: async (name) => {
        assert.equal(name, "android.permission.health.READ_STEPS");
        return granted;
      },
    };
    native.NativeModules.AloHealth = {
      readSelectedToday: async (ids) => {
        assert.deepEqual(ids, ["STEPS"]);
        reads++;
        return { day, steps: 1234 };
      },
    };
    const { Connect } = load("./Health");
    const props = { uid: owner.owner, account: owner, day, entry: null, update: () => updates++ };
    const screen = () => render(Connect, props);
    press(screen(), "Schritte lesen");
    press(screen(), "Ausgewählte heutige Werte laden");
    await settle();
    assert(text(screen()).includes("1.234"));
    granted = false;
    press(screen(), "Im Alo-Konto speichern");
    await settle();
    assert(!text(screen()).includes("1.234"));
    assert(text(screen()).includes("Leserechte fehlen oder wurden entzogen"));
    assert.equal(authReads, 0, "revoked grant cannot start an account write");
    assert.equal(writes, 0);
    granted = true;
    press(screen(), "Ausgewählte heutige Werte laden");
    await settle();
    assert(text(screen()).includes("1.234"));
    granted = false;
    appListener("active");
    await settle();
    assert(!text(screen()).includes("1.234"));
    assert.equal(reads, 2, "resume never reads fresh health data");
    assert.equal(writes, 0);
    granted = true;
    press(screen(), "Ausgewählte heutige Werte laden");
    await settle();
    press(screen(), "Im Alo-Konto speichern");
    await settle();
    assert.equal(authReads, 1);
    assert.equal(writes, 1);
    assert.equal(updates, 1);
    assert(text(screen()).includes("Gesundheitsdaten gespeichert"));
    liveHealth = false;
    assert.equal(screen(), null);
    reset();
    cache["./client"].db = previousDb;
    delete native.Platform.Version;
    delete native.AppState.currentState;
    delete native.NativeModules.AloHealth;
    delete native.PermissionsAndroid;
  }
  {
    delete cache["./MarketBlocks"];
    const { NativeNotificationSettings } = load("./NativeNotificationSettings");
    let status = "permission",
      promotionStatus = "notifications-off";
    const requests = [],
      opens = [],
      promotionOpens = [];
    native.NativeModules.AloLiveTimer = {
      getNotificationReadiness: async () => status,
      getLiveUpdateStatus: async () => promotionStatus,
      openLiveUpdateSettings: async () => {
        promotionOpens.push("open");
        return true;
      },
      openNotificationSettings: async (channel) => {
        opens.push(channel);
        return true;
      },
    };
    native.PermissionsAndroid = {
      request: async (permission) => {
        requests.push(permission);
        return "denied";
      },
    };
    const screen = () => render(NativeNotificationSettings, {});
    screen();
    await settle();
    let settings = screen();
    assert(text(settings).includes("Benachrichtigungsberechtigung fehlt"));
    assert.deepEqual(requests, []);
    press(settings, "Berechtigung anfragen");
    await settle();
    assert.deepEqual(requests, ["android.permission.POST_NOTIFICATIONS"]);
    press(screen(), "Android-Einstellungen öffnen");
    await settle();
    assert.deepEqual(opens, [false]);
    status = "channel-disabled";
    appListener("active");
    await settle();
    settings = screen();
    assert(text(settings).includes("Live-Timer-Kanal ist ausgeschaltet"));
    assert(!text(settings).includes("Berechtigung anfragen"));
    press(settings, "Live-Timer-Kanal öffnen");
    await settle();
    assert.deepEqual(opens, [false, true]);
    // A stale visible action must not open another screen when the OS changes.
    status = "unsupported";
    press(screen(), "Live-Timer-Kanal öffnen");
    await settle();
    assert.deepEqual(opens, [false, true]);
    assert(text(screen()).includes("nicht verfügbar"));
    assert(!text(screen()).includes("Android-Einstellungen öffnen"));
    status = "enabled";
    promotionStatus = "promotion-off";
    appListener("active");
    await settle();
    settings = screen();
    assert(text(settings).includes("Live-Updates-Einstellungen öffnen"));
    assert.deepEqual(promotionOpens, []);
    press(settings, "Live-Updates-Einstellungen öffnen");
    await settle();
    assert.deepEqual(promotionOpens, ["open"]);
    const stale = screen();
    promotionStatus = "ready";
    press(stale, "Live-Updates-Einstellungen öffnen");
    await settle();
    assert.deepEqual(promotionOpens, ["open"]);
    assert(!text(screen()).includes("Live-Updates-Einstellungen öffnen"));
    assert(text(screen()).includes("tatsächliche Anzeige entscheidet dein Gerät"));
    promotionStatus = "promoted";
    appListener("active");
    await settle();
    assert(text(screen()).includes("als hervorgehobenes Live Update"));
    const { normalizeLiveUpdateStatus, liveUpdateSettingsAllowed } = load("./live-update-status");
    assert.equal(normalizeLiveUpdateStatus({ promoted: true }), "failed");
    assert.equal(liveUpdateSettingsAllowed("standard"), false);
    assert.equal(liveUpdateSettingsAllowed("promotion-off"), true);
    reset();
    delete native.NativeModules.AloLiveTimer;
    delete native.PermissionsAndroid;
  }
  {
    reset();
    const { NativeLiveRestTimer } = load("./NativeLiveRestTimer");
    native.Platform.Version = 36;
    const posts = [],
      cancels = [],
      requests = [];
    let promoted = "promoted";
    native.NativeModules.AloLiveTimer = {
      showCountdown: async (id, deadline) => {
        posts.push([id, deadline]);
        return "posted";
      },
      cancelCountdown: async (id) => {
        cancels.push(id);
        return true;
      },
      getLiveUpdateStatus: async () => promoted,
    };
    native.PermissionsAndroid = {
      RESULTS: { GRANTED: "granted" },
      request: async (p) => {
        requests.push(p);
        return "granted";
      },
    };
    const props = { deadline: Date.now() + 120000 };
    const screen = () => render(NativeLiveRestTimer, props);
    let timer = screen();
    assert.equal(posts.length, 0);
    assert.equal(requests.length, 0);
    press(timer, "Timer auf Sperrbildschirm anzeigen");
    await settle();
    timer = screen();
    assert.equal(posts.length, 1);
    assert.equal(requests.length, 1);
    appListener("active");
    await settle();
    timer = screen();
    assert(text(timer).includes("als hervorgehobenes Live Update"));
    promoted = "not-posted";
    appListener("active");
    await settle();
    timer = screen();
    assert(text(timer).includes("Timer erneut anzeigen"));
    assert.equal(posts.length, 1, "dismissed status must not re-post");
    press(timer, "Timer erneut anzeigen");
    await settle();
    timer = screen();
    assert.equal(posts.length, 2, "explicit fresh opt-in");
    assert.notEqual(posts[0][0], posts[1][0]);
    assert(cancels.includes(posts[0][0]));
    reset();
    await settle();
    assert(cancels.includes(posts[1][0]));
    delete native.Platform.Version;
    delete native.NativeModules.AloLiveTimer;
    delete native.PermissionsAndroid;
  }
  {
    reset();
    const { NativeDeviceReminder } = load("./NativeDeviceReminder");
    const calls = [];
    let status = "idle";
    let remainingMs = 0;
    let channel = "new";
    let blocked = false;
    let nativeSettingsOpened = true;
    const bridge = {
      getDeviceReminderStatus: async () => ({
        status,
        remainingMs,
        deliveryBlocked: blocked,
        channel,
      }),
      openDeviceReminderChannelSettings: async () => {
        calls.push(["channel-settings"]);
        return nativeSettingsOpened;
      },
      scheduleDeviceReminder: async (minutes) => {
        calls.push(["schedule", minutes]);
        status = "pending";
        channel = "enabled";
        remainingMs = minutes * 60000;
        return "scheduled";
      },
      cancelDeviceReminder: async () => {
        calls.push(["cancel"]);
        status = "idle";
        remainingMs = 0;
        return true;
      },
    };
    const screen = () => render(NativeDeviceReminder, { bridge });
    screen();
    await settle();
    let ui = screen();
    assert(text(ui).includes("Keine Geräte-Erinnerung"));
    assert.deepEqual(calls, []);
    assert(!text(ui).includes("Geräte-Erinnerungskanal öffnen"));
    press(ui, "30 Min.");
    ui = screen();
    press(ui, "Erinnerung planen");
    await settle();
    ui = screen();
    assert.deepEqual(calls, [["schedule", 30]]);
    assert(text(ui).includes("frühestens in 30 Min."));
    assert(!text(ui).includes("Erinnerung planen"));
    assert(text(ui).includes("Geräte-Erinnerungskanal eingeschaltet"));
    channel = "disabled";
    blocked = true;
    press(ui, "Geräte-Erinnerungskanal öffnen");
    await settle();
    ui = screen();
    assert.deepEqual(calls, [["schedule", 30], ["channel-settings"]]);
    assert(text(ui).includes("Android blockiert derzeit die Zustellung"));
    assert(text(ui).includes("Geräte-Erinnerungskanal ausgeschaltet"));
    nativeSettingsOpened = false;
    press(ui, "Geräte-Erinnerungskanal öffnen");
    await settle();
    ui = screen();
    assert(text(ui).includes("Aktion konnte nicht bestätigt werden"));
    assert.deepEqual(calls, [["schedule", 30], ["channel-settings"], ["channel-settings"]]);
    nativeSettingsOpened = true;
    channel = "new";
    press(ui, "Geräte-Erinnerungskanal öffnen");
    await settle();
    ui = screen();
    assert.deepEqual(calls, [["schedule", 30], ["channel-settings"], ["channel-settings"]]);
    assert(!text(ui).includes("Geräte-Erinnerungskanal öffnen"));
    blocked = false;
    channel = "enabled";
    press(ui, "Erinnerung abbrechen");
    await settle();
    ui = screen();
    const expected = [["schedule", 30], ["channel-settings"], ["channel-settings"], ["cancel"]];
    assert.deepEqual(calls, expected);
    status = "permission";
    press(ui, "Erinnerung planen");
    await settle();
    assert.deepEqual(calls, expected);
    assert(text(screen()).includes("Benachrichtigungsberechtigung fehlt"));
    assert(!text(screen()).includes("Erinnerung planen"));
    reset();
  }
  {
    reset();
    cache["react-native-svg"].Polygon = "Polygon";
    cache["react-native-svg"].G = "G";
    for (const component of ["Path", "Defs", "RadialGradient", "Stop", "Rect"])
      cache["react-native-svg"][component] = component;
    const webLock = JSON.parse(
      fs.readFileSync(path.join(__dirname, "../package-lock.json"), "utf8"),
    );
    assert.equal(
      webLock.packages["node_modules/lucide-react"].version,
      "0.575.0",
      "Review original Web skill glyphs when the Web icon package changes",
    );
    const { LifeProgress } = load("./NativeLifePanel");
    const { reconcileLifeFacts } = load("./life-rpg");
    const { facts } = reconcileLifeFacts({ workouts: 5, battles: 0, friends: 2, longestStreak: 7 });
    for (const width of [320, 390, 768]) {
      for (const mode of [false, true]) {
        dimensions = { width, height: 800, fontScale: 1.4 };
        light = mode;
        reset();
        const props = { facts, tone: nativeToolColors(90, light) };
        let life = render(LifeProgress, props);
        assert(text(life).includes("Mindestwert"));
        const { graphGlyphs, glyphCircles } = load("./native-life-glyphs");
        const glyphs = nodes(life, (n) => n.type === "Path");
        assert.equal(glyphs.length, 19);
        assert.equal(new Set(glyphs.map((n) => n.props.d)).size, 19);
        const positioned = nodes(
          life,
          (n) => n.type === "G" && typeof n.props.transform === "string",
        );
        assert.equal(positioned.length, 6);
        assert.equal(new Set(positioned.map((n) => n.props.transform)).size, 6);
        assert(positioned.every((n) => n.props.transform.startsWith("translate(")));
        assert.deepEqual(
          positioned.map((group) => nodes(group, (n) => n.type === "Path").map((n) => n.props.d)),
          Object.values(graphGlyphs),
        );
        assert.deepEqual(
          positioned.map((group) =>
            nodes(group, (n) => n.type === "Circle").map((n) => [
              n.props.cx,
              n.props.cy,
              n.props.r,
            ]),
          ),
          Object.values(glyphCircles).map((list) => list.map((c) => [c.cx, c.cy, c.r])),
        );
        assert(
          nodes(
            life,
            (n) =>
              n.type === "Text" && String(n.props.accessibilityLabel).endsWith("· Mindestwert"),
          ).length === 1,
        );
        assert.equal(nodes(life, (n) => n.type === "RadialGradient").length, 1);

        for (const skill of [
          "Stärke",
          "Intelligenz",
          "Strategie",
          "Sozial",
          "Kreativität",
          "Disziplin",
        ])
          assert(text(life).includes(skill), skill);
        press(life, "Stärke Details");
        life = render(LifeProgress, props);
        assert(text(life).includes("5 Trainings"));
        assert(text(life).includes("50 Punkte"));
        assert(text(life).includes("Nicht verfügbar"));
        press(life, "Rahmen und Abzeichen ansehen");
        life = render(LifeProgress, props);
        assert(text(life).includes("Nur Vorschau"));
        assert(text(life).includes("Rahmen Stärke"));
      }
    }
    reset();
  }
  {
    reset();
    const { NativeWorkspaceTabs } = load("./NativeToolsApp");
    for (const mode of [false, true]) {
      light = mode;
      for (const width of [320, 390, 768]) {
        dimensions = { width, height: 800, fontScale: 1.5 };
        let active = true;
        const routes = [];
        const scope = {
          current: () => active,
          go: (id) => routes.push(id),
          keyboardVisible: false,
        };
        const tools = render(NativeWorkspaceTabs, { ...scope, page: "Werkzeuge" });
        const buttons = nodes(tools, (n) => n.props?.accessibilityRole === "tab");
        assert.deepEqual(
          buttons.map((b) => b.props.accessibilityLabel),
          ["Werkzeuge", "Apps", "Marketplace"],
        );
        assert.equal(buttons[0].props.accessibilityState.selected, true);
        for (const b of buttons) b.props.onPress();
        assert.deepEqual(routes, ["Apps", "Marketplace"]);
        active = false;
        buttons[1].props.onPress();
        assert.equal(routes.length, 2);
        assert.equal(render(NativeWorkspaceTabs, { ...scope, page: "Werkzeuge" }), null);
        active = true;
        assert.equal(render(NativeWorkspaceTabs, { ...scope, page: "Apps" }), null);
        assert.equal(
          render(NativeWorkspaceTabs, { ...scope, page: "Werkzeuge", keyboardVisible: true }),
          null,
        );
        const market = render(NativeWorkspaceTabs, { ...scope, page: "Marketplace" });
        assert.equal(
          nodes(market, (n) => n.props?.accessibilityRole === "tab")[2].props.accessibilityState
            .selected,
          true,
        );
      }
    }
    reset();
  }
  {
    const { createBoardNavigation } = load("./NativeToolsApp");
    let active = true;
    let state = "clean";
    const visits = [];
    const alerts = [];
    const board = createBoardNavigation({
      current: () => active,
      state: () => state,
      close: () => {
        active = false;
        visits.push("close");
      },
      open: (id) => visits.push(id),
      alert: (...args) => alerts.push(args),
    });
    board.openTool("board");
    board.openTool("invalid");
    assert.deepEqual(visits, []);
    state = "blocked";
    board.leave(() => visits.push("Mira"));
    assert.deepEqual(visits, []);
    state = "draft";
    board.leave(() => visits.push("Apps"));
    board.leave(() => visits.push("Mira"));
    assert.equal(alerts.length, 1, "only the first destination can be confirmed");
    alerts[0][2][0].onPress();
    assert.deepEqual(visits, [], "cancel does not leave");
    board.openTool("max");
    alerts[1][3].onDismiss();
    alerts[1][2][1].onPress();
    assert.deepEqual(visits, [], "dismissed prompt is stale");
    board.openTool("max");
    alerts[2][2][1].onPress();
    alerts[2][2][1].onPress();
    assert.deepEqual(visits, ["close", "max"], "discard continues exact tool once");
    const revoked = createBoardNavigation({
      current: () => active,
      state: () => state,
      close: () => visits.push("unexpected"),
      open: (id) => visits.push(id),
      alert: (...args) => alerts.push(args),
    });
    active = true;
    revoked.leave(() => visits.push("Nexus"));
    active = false;
    alerts.at(-1)[2][1].onPress();
    assert.deepEqual(visits, ["close", "max"], "revoked owner cannot navigate");
    active = true;
    state = "clean";
    board.leave(() => visits.push("Apps"));
    assert.deepEqual(visits, ["close", "max", "close", "Apps"], "clean exit is direct");
  }
  const source = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert(
    source.includes('page === "Werkzeuge" && (') &&
      source.includes("<NativeToolsApp") &&
      source.includes("<NativeWorkspaceTabs") &&
      source.includes('routeNow.current === "Werkzeuge"') &&
      source.includes("boardNavigation={boardNavigation}") &&
      source.includes("boardNavigation.current.leave(() => navigate(p, pathId))") &&
      source.includes("boardNavigation.current.leave()") &&
      source.includes('scrollEnabled={page !== "Werkzeuge" || !boardDrawing}'),
  );
  console.log(
    "42 Web IDs, actual native 320/390/768 themes, calculation, clipboard, warmup, shopping/countdown/recipe, grades/cards/race, actual Mira edits/reads and owner-isolated serialized local persistence passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
