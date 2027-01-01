const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { transformSync } = require("@babel/core");
let state = [],
  refs = [],
  effects = [],
  scheduled = [],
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
        state[i] = typeof v === "function" ? v(state[i]) : v;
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
const native = {
  ...Object.fromEntries(
    ["View", "Text", "TextInput", "Pressable", "ScrollView", "Modal", "KeyboardAvoidingView"].map(
      (key) => [key, key],
    ),
  ),
  Platform: { OS: "android" },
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
const cache = {
  "expo-secure-store": dailyVault,
  react,
  "react-native": native,
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "react-native-svg": { __esModule: true, default: "Svg", Circle: "Circle" },
  "./MarketBlocks": { useLocal: (key, initial) => [...react.useState(initial), true] },
};
function load(name) {
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const basename = name.endsWith(".ts") ? name.slice(0, -3) : name;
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
  const catalog = load("./native-tool-catalog"),
    { nativeToolColors } = load("./app-icon-colors");
  const { ToolsCatalogView } = load("./NativeToolsApp");
  const { StrengthPanel, PlatesPanel, WarmupPanel, ClipboardPanel } = load("./NativeToolPanels");
  assert.equal(catalog.nativeTools.length, 42);
  assert.equal(new Set(catalog.nativeTools.map((t) => t.id)).size, 42);
  assert.equal(catalog.nativeToolGroups.length, 6);
  assert.deepEqual(
    catalog.nativeTools
      .filter((t) => catalog.supportedTool(t.id))
      .map((t) => t.id)
      .sort(),
    ["clip", "countdown", "max", "plates", "recipes", "shopping", "warmup"],
  );
  assert.equal(catalog.nativeTool("max").status, "partial");
  assert.equal(catalog.nativeTool("pdf").status, "unavailable");
  assert.equal(catalog.nativeTool("__proto__"), null);
  assert(catalog.searchNativeTools("hantel").some((t) => t.id === "plates"));
  assert(catalog.searchNativeTools("woerter zaehlen").some((t) => t.id === "clip"));
  assert.equal(catalog.searchNativeTools("ganzunbekannt42").length, 0);
  assert.deepEqual(catalog.toggleToolFavorite([], "pdf"), []);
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
        "Noch nicht verfügbar",
        "Zwischenablage",
      ])
        assert(s.includes(label), label);
      press(tree, "Hantelscheiben");
      assert.equal(log.pop(), "plates");
      const pdf = nodes(
        tree,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel?.startsWith("PDF-Studio"),
      )[0];
      assert(pdf.props.disabled);
      const filtered = render(ToolsCatalogView, { ...props, query: "hantel" });
      assert(text(filtered).includes("Hantelscheiben"));
      assert(!text(filtered).includes("PDF-Studio"));
      reset();
      const tone = nativeToolColors(0, light);
      let tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("70 kg"));
      field(tool, "Gewicht", "100");
      field(tool, "Wiederholungen", "5");
      tool = render(StrengthPanel, { tone });
      assert(text(tool).includes("116,5 kg"));
      field(tool, "Wiederholungen", "13");
      assert(text(render(StrengthPanel, { tone })).includes("1–12 Wiederholungen"));
      reset();
      tool = render(PlatesPanel, { tone, uid: "synthetic", current: () => true });
      assert(text(tool).includes("1 × 20 kg"));
      field(tool, "Zielgewicht", "101");
      tool = render(PlatesPanel, { tone, uid: "synthetic", current: () => true });
      assert(text(tool).includes("es fehlen"));
    }
  reset();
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

  reset();
  const source = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert(
    source.includes('page === "Werkzeuge" && (') &&
      source.includes("<NativeToolsApp") &&
      source.includes('routeNow.current === "Werkzeuge"'),
  );
  console.log(
    "42 Web IDs, actual native 320/390/768 themes, calculation, clipboard, warmup, shopping/countdown/recipe and owner-isolated serialized local persistence passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
