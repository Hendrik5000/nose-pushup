const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { transformSync } = require("@babel/core");
async function run() {
  let values = [],
    refs = [],
    effects = [],
    pending = [],
    si = 0,
    ri = 0,
    ei = 0,
    light = false;
  let dimensions = { width: 390, height: 800, fontScale: 1 };
  let micChecks = 0;
  const react = {
    __esModule: true,
    createContext: () => ({}),
    useContext: () => ({ light }),
    forwardRef: (fn) => (props) => fn(props, null),
    Fragment: "Fragment",
    useState(initial) {
      const i = si++;
      if (!(i in values)) values[i] = typeof initial === "function" ? initial() : initial;
      return [
        values[i],
        (v) => {
          values[i] = typeof v === "function" ? v(values[i]) : v;
        },
      ];
    },
    useRef(current) {
      const i = ri++;
      return refs[i] ?? (refs[i] = { current });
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
    createElement(type, props, ...children) {
      return typeof type === "function"
        ? type({ ...props, children })
        : { type, props: props || {}, children };
    },
  };
  react.default = react;
  const rn = {
    View: "View",
    Text: "Text",
    ScrollView: "ScrollView",
    TextInput: "TextInput",
    Pressable: "Pressable",
    Modal: "Modal",
    Platform: { OS: "android" },
    NativeModules: {},
    useWindowDimensions: () => dimensions,
    PermissionsAndroid: {
      check: async () => {
        micChecks++;
        return true;
      },
    },
  };
  const cache = {
    react,
    "react-native": rn,
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-linear-gradient": { LinearGradient: "Gradient" },
    "expo-crypto": { randomUUID: () => "synthetic" },
    "./Art": { Robot: "Robot", MiraMark: "MiraMark" },
    "./Welcome": {
      SelectedCompanion: "SelectedCompanion",
      Pets: ({ pick }) =>
        react.createElement("Pressable", {
          accessibilityLabel: "Mochi auswählen",
          onPress: () => pick("mochi"),
        }),
    },
    "./SoftPets": { MIRA_MASCOTS: [{ id: "mochi", label: "Mochi" }] },
  };
  function load(name) {
    if (cache[name]) return cache[name];
    if (name.startsWith("lucide-react-native/")) return "Icon";
    const base = name.replace(/\.(ts|js)$/, "");
    const file = [".js", ".ts", ".tsx"]
      .map((e) => path.join(__dirname, base + e))
      .find(fs.existsSync);
    assert(file, name);
    const result = {},
      code = transformSync(fs.readFileSync(file, "utf8"), {
        plugins: [
          ["@babel/plugin-transform-typescript", { isTSX: true }],
          "@babel/plugin-transform-react-jsx",
          "@babel/plugin-transform-modules-commonjs",
        ],
      }).code;
    new Function("exports", "require", code)(result, load);
    return (cache[name] = result);
  }
  function reset() {
    effects.forEach((v) => v?.stop?.());
    values = [];
    refs = [];
    effects = [];
  }
  function render(Component, props) {
    si = ri = ei = 0;
    pending = [];
    const tree = Component(props);
    pending.forEach((fn) => fn());
    return tree;
  }
  function nodes(node, filter) {
    if (Array.isArray(node)) return node.flatMap((n) => nodes(n, filter));
    if (!node || typeof node !== "object") return [];
    return [
      ...(filter(node) ? [node] : []),
      ...nodes(node.children?.length ? node.children : node.props?.children, filter),
    ];
  }
  function button(tree, label) {
    const found = nodes(
      tree,
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === label,
    );
    assert.equal(found.length, 1, label);
    return found[0];
  }
  function press(tree, label) {
    const b = button(tree, label);
    assert(!b.props.disabled, label);
    b.props.onPress();
  }
  const { NativeMiraSettings, NativeMiraSettingsHeader } = load("./NativeMiraSettings");
  const uid = "00000000-0000-4000-8000-000000000001",
    events = [];
  let active = true;
  const props = {
    account: { owner: uid, epoch: 1, current: () => active },
    current: () => active,
    gateway: null,
    receipt: null,
    localReady: true,
    bottomInset: 24,
    localError: false,
    mascot: "mochi",
    mascotStatus: "Gespeichert",
    scene: true,
    readReplies: false,
    sessionCount: 2,
    onMascot: (p) => events.push(p),
    onLoadMascot: () => events.push("load"),
    onRetry: () => events.push("retry"),
    onScene: () => events.push("scene"),
    onReadReplies: () => events.push("voice"),
    go: (p) => events.push(p),
  };
  for (const l of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      light = l;
      dimensions = { width, height: 800, fontScale: 1.3 };
      let t = render(NativeMiraSettings, props);
      for (const label of [
        "Miras Stimme",
        "Alo Pets",
        "KI-Anbieter",
        "Daten, die beim Senden mitgehen",
        "Spracheingabe",
        "Nutzung und Aktivität",
        "Mondlandschaft",
      ])
        assert(!button(t, label).props.disabled);
      for (const label of ["Antwortstil", "Agent", "Alo Code", "Mira-Gedächtnis", "Datenfreigaben"])
        assert(button(t, label).props.disabled);
      assert(
        !JSON.stringify(t).includes("Text und Medien"),
        "Web app settings route does not offer media link",
      );
      press(t, "Miras Stimme");
      t = render(NativeMiraSettings, props);
      const sheet = nodes(t, (n) => n.props?.accessibilityViewIsModal)[0];
      assert(sheet, "native modal exists");
      assert(JSON.stringify(sheet.props.style).includes('"paddingBottom":24') || width >= 640);
      press(t, "Antworten vorlesen");
      assert.equal(events.at(-1), "voice");
      press(t, "Einstellungsfenster schließen");
      t = render(NativeMiraSettings, props);
      press(t, "Alo Pets");
      t = render(NativeMiraSettings, props);
      press(t, "Mochi auswählen");
      assert.equal(events.at(-1), "mochi");
      press(t, "Einstellungsfenster schließen");
      t = render(NativeMiraSettings, props);
      press(t, "Daten, die beim Senden mitgehen");
      t = render(NativeMiraSettings, props);
      assert(JSON.stringify(t).includes("bis zu sieben"));
      press(t, "Einstellungsfenster schließen");
      t = render(NativeMiraSettings, props);
      press(t, "Mondlandschaft");
      t = render(NativeMiraSettings, props);
      const switchNode = nodes(
        t,
        (n) =>
          n.props?.accessibilityRole === "switch" &&
          n.props?.accessibilityLabel === "Mondlandschaft",
      )[0];
      assert(switchNode);
      switchNode.props.onPress();
      assert.equal(events.at(-1), "scene");
      press(t, "Einstellungsfenster schließen");
      t = render(NativeMiraSettings, props);
      press(t, "Nutzung und Aktivität");
      t = render(NativeMiraSettings, props);
      press(t, "Gesprächsverlauf öffnen");
      assert.equal(events.at(-1), "Verlauf");
    }
  reset();
  active = true;
  const replyMenu = render(NativeMiraSettings, { ...props, replyClient: {} });
  assert(!button(replyMenu, "Antwortstil").props.disabled);
  assert(!button(replyMenu, "Mira-Gedächtnis").props.disabled);
  reset();
  const workProps = { ...props, openWork: (mode) => events.push(mode) };
  let work = render(NativeMiraSettings, workProps);
  press(work, "Agent");
  assert.equal(events.at(-1), "agent");
  press(work, "Alo Code");
  assert.equal(events.at(-1), "code");
  active = false;
  press(work, "Agent");
  assert.equal(events.at(-1), "code");
  active = true;
  reset();
  let t = render(NativeMiraSettings, props);
  press(t, "KI-Anbieter");
  t = render(NativeMiraSettings, props);
  assert(JSON.stringify(t).includes("Gespeicherte Web-Auswahl"));
  press(t, "Einstellungsfenster schließen");
  t = render(NativeMiraSettings, props);
  press(t, "Spracheingabe");
  t = render(NativeMiraSettings, props);
  press(t, "Mikrofonberechtigung prüfen");
  await new Promise((resolve) => setImmediate(resolve));
  t = render(NativeMiraSettings, props);
  assert(JSON.stringify(t).includes("Mikrofonberechtigung erteilt"));
  assert.equal(micChecks, 1);
  press(t, "Einstellungsfenster schließen");
  t = render(NativeMiraSettings, props);
  active = false;
  press(t, "Alo Pets");
  t = render(NativeMiraSettings, props);
  assert(!JSON.stringify(t).includes("Mochi auswählen"));
  const hdr = render(NativeMiraSettingsHeader, { close: () => events.push("close") });
  const heading = nodes(hdr, (n) => n.props?.accessibilityRole === "header")[0];
  assert(JSON.stringify(heading.props.style).includes('"textAlign":"center"'));
  assert(JSON.stringify(hdr).includes("MiraMark"));
  press(hdr, "Mira-Einstellungen schließen");
  assert.equal(events.at(-1), "close");
  reset();
  active = true;
  const { NativeMiraActivity } = load("./NativeMiraActivity");
  const { createNativeMiraActivityStore } = load("./native-mira-activity");
  const memory = new Map();
  const activityStore = createNativeMiraActivityStore({
    getItemAsync: async (k) => memory.get(k) ?? null,
    setItemAsync: async (k, v) => {
      memory.set(k, v);
    },
  });
  await activityStore.append(uid, () => active, "shopping-add", 2);
  const activityProps = { store: activityStore, account: props.account, current: props.current };
  let history = render(NativeMiraActivity, activityProps);
  await new Promise((resolve) => setImmediate(resolve));
  history = render(NativeMiraActivity, activityProps);
  assert(JSON.stringify(history).includes("Einkaufsliste ergänzt"));
  press(history, "Lokales Protokoll löschen");
  history = render(NativeMiraActivity, activityProps);
  press(history, "Protokoll wirklich löschen");
  await new Promise((resolve) => setImmediate(resolve));
  history = render(NativeMiraActivity, activityProps);
  assert(JSON.stringify(history).includes("Keine lokal verfügbaren Mira-Aktivitäten"));
  assert.deepEqual(await activityStore.read(uid, () => active), []);
  active = false;
  history = render(NativeMiraActivity, activityProps);
  assert(!JSON.stringify(history).includes("Einkaufsliste ergänzt"));
  reset();
  console.log(
    "Mira settings: Web groups, real modals, existing controls, read-only mic, owner guard and 320/390/768 both themes passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
