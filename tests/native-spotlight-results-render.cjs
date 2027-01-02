/* Offline JSX contract: the real components, a simulated native renderer, no network or data. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
let appearance, dimensions, values, refs, stateAt, refAt;
function reset() {
  values = [];
  refs = [];
}
function render(component, props) {
  stateAt = refAt = 0;
  return component(props);
}
const react = {
  __esModule: true,
  createContext: () => ({}),
  useContext: () => appearance,
  forwardRef: (fn) => (props) => fn(props, null),
  createElement(type, props, ...children) {
    assert.ok(type, "Missing component");
    return typeof type === "function" ? type({ ...props, children }) : { type, props, children };
  },
  Fragment: "group",
  useState(initial) {
    const index = stateAt++;
    if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial;
    return [
      values[index],
      (value) => (values[index] = typeof value === "function" ? value(values[index]) : value),
    ];
  },
  useRef(initial) {
    const index = refAt++;
    if (!(index in refs)) refs[index] = { current: initial };
    return refs[index];
  },
  useEffect() {},
};
react.default = react;
const cache = {
  "react-native-svg": {
    __esModule: true,
    default: "Svg",
    Defs: "Defs",
    RadialGradient: "RadialGradient",
    Stop: "Stop",
    Rect: "Rect",
  },
  react,
  "react-native": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    ScrollView: "ScrollView",
    TextInput: "TextInput",
    Modal: "Modal",
    Keyboard: { dismiss() {} },
    useWindowDimensions: () => dimensions,
    NativeModules: { AloTextPicker: { copyResult: async () => {} } },
  },
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "expo-secure-store": { __esModule: true },
  "expo-crypto": require("node:crypto"),
  "./Art": { MiraMark: "MiraMark" },
};
function load(name) {
  if (name.startsWith("./")) name = name.replace(/\.(?:js|tsx?)$/, "");
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".tsx", ".ts"]
    .map((ext) => path.resolve(__dirname, "../expo", name + ext))
    .find((f) => fs.existsSync(f));
  assert(file, name);
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const api = {};
  new Function("exports", "require", compiled)(api, load);
  return (cache[name] = api);
}
function button(node, label) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const result = button(child, label);
      if (result) return result;
    }
  } else if (node && typeof node === "object") {
    if (node.props?.accessibilityLabel === label) return node;
    return button(node.children, label) || button(node.props?.children, label);
  }
}
const { SpotlightPanel } = load("./Spotlight");
const { Library, useDock } = load("./Library");
const { createSpotlightAccountScope } = load("./spotlight-scope");

for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390])
    for (const fontScale of [1, 1.5]) {
      dimensions = { width, height: 800, fontScale };
      reset();
      const scope = createSpotlightAccountScope();
      scope.update("area-probe");
      const lease = scope.capture("area-probe");
      const opened = [],
        drafted = [];
      let query = "Training";
      const results = [
        { id: "Training", label: "Training" },
        { id: "Nexus", label: "Nexus" },
        { id: "Wecker", label: "Wecker" },
      ];
      function panel() {
        return render(SpotlightPanel, {
          query,
          lease,
          results,
          availableRoutes: ["Training", "Übungen", "Programme", "Nexus", "Werkzeuge"],
          onQuery: (value) => (query = value),
          onClose() {},
          onOpen: (id, tool) => opened.push(tool ? [id, tool] : id),
          onAskMira: (text) => {
            drafted.push(text);
            return "ready";
          },
          renderPicture: () => null,
        });
      }
      const all = panel();
      for (const label of ["Alle", "Training", "Mira", "Nexus", "Alo"]) {
        const tab = button(all, label);
        assert.equal(tab.props.accessibilityState.selected, label === "Alle");
        const style = tab.props.style({ pressed: false });
        assert(style.minWidth >= 44 && style.minHeight >= 44);
      }
      const staleHit = button(all, "Training öffnen"),
        staleAction = button(all, "Übungen auswählen");
      assert(staleHit && staleAction && button(all, "Trainingsprogramme ansehen"));
      assert.equal(button(all, "Wecker öffnen"), undefined);
      button(all, "Suchergebnisse anzeigen").props.onPress();
      assert.deepEqual(opened, []);
      assert.deepEqual(drafted, []);
      button(all, "Nexus").props.onPress();
      staleHit.props.onPress();
      staleAction.props.onPress();
      assert.deepEqual(opened, []);
      const filtered = panel();
      assert(button(filtered, "Nexus").props.accessibilityState.selected);
      assert(button(filtered, "Nexus öffnen"));
      assert.equal(button(filtered, "Training öffnen"), undefined);
      assert(button(filtered, "Mira fragen: „Training“"));
      const beforeClear = button(filtered, "Übungen auswählen");
      button(filtered, "Suche zurücksetzen").props.onPress();
      beforeClear.props.onPress();
      assert.deepEqual(opened, []);
      const blank = panel();
      assert.equal(button(blank, "Alle"), undefined);
      button(blank, "Überall suchen").props.onChangeText("2+2");
      const calculation = panel();
      assert(button(calculation, "Alle").props.accessibilityState.selected);
      assert(button(calculation, "Ergebnis kopieren"));
      assert.equal(button(calculation, "Übungen auswählen"), undefined);
      button(calculation, "Überall suchen").props.onChangeText("Training");
      const again = panel();
      button(again, "Übungen auswählen").props.onPress();
      button(again, "Trainingsprogramme ansehen").props.onPress();
      assert.deepEqual(opened, ["Übungen", "Programme"]);
      button(again, "Mira fragen: „Training“").props.onPress();
      assert.deepEqual(drafted, ["Training"]);
      button(again, "Überall suchen").props.onChangeText("Glücksrad");
      const wheel = button(panel(), "Glücksrad öffnen");
      assert.deepEqual(opened, ["Übungen", "Programme"]);
      wheel.props.onPress();
      assert.deepEqual(opened.pop(), ["Werkzeuge", "wheel"]);
      scope.update("other");
      scope.update("area-probe");
      wheel.props.onPress();
      button(again, "Übungen auswählen").props.onPress();
      button(again, "Mira fragen: „Training“").props.onPress();
      assert.deepEqual(opened, ["Übungen", "Programme"]);
      assert.deepEqual(drafted, ["Training"]);
    }
  dimensions = { width: 320, height: 800, fontScale: 1 };
  reset();
  stateAt = refAt = 0;
  const scope = createSpotlightAccountScope();
  scope.update("modal-probe");
  const account = scope.capture("modal-probe");
  const dock = useDock("modal-probe", "Apps");
  dock.query = "Training";
  dock.filter = (value) => (dock.query = value);
  reset();
  const calls = [];
  const home = () =>
    render(Library, { dock, go: (id) => calls.push(id), spotlightAccount: account });
  button(home(), "Überall suchen").props.onPress();
  const modal = home();
  const first = button(modal, "Übungen auswählen"),
    second = button(modal, "Trainingsprogramme ansehen");
  first.props.onPress();
  second.props.onPress();
  assert.deepEqual(calls, ["Übungen"]);
  button(home(), "Überall suchen").props.onPress();
  const next = home();
  first.props.onPress();
  second.props.onPress();
  assert.deepEqual(calls, ["Übungen"]);
  button(next, "Trainingsprogramme ansehen").props.onPress();
  assert.deepEqual(calls, ["Übungen", "Programme"]);
  // Actual Library hands off only an explicit alarm-time draft after a tap.
  reset();
  dock.query = "Wecker 6:45";
  const alarmVisits = [];
  const alarmHome = () =>
    render(Library, {
      dock,
      go: (id, value) => alarmVisits.push([id, value]),
      spotlightAccount: account,
    });
  button(alarmHome(), "Überall suchen").props.onPress();
  const alarmModal = alarmHome();
  const alarm = button(alarmModal, "Weckzeit 06:45 vorbereiten");
  assert(alarm);
  assert.deepEqual(alarmVisits, []);
  alarm.props.onPress();
  alarm.props.onPress();
  assert.deepEqual(alarmVisits, [["Wecker", "06:45"]]);
}
console.log(
  "Native Spotlight actual JSX category, action, clear, stale account and modal leases passed.",
);
