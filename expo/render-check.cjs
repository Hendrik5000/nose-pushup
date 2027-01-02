// Exercise JSX branches with host elements and inactive effects, without Android or a session.
const { transformSync } = require("@babel/core"),
  fs = require("fs"),
  assert = require("node:assert/strict");
let appearance = { light: false, haptic: true, sound: true };
const react = {
  createContext: () => ({}),
  useContext: () => appearance,
  forwardRef: (fn) => (props) => fn(props, null),
  memo: (fn) => fn,
  createElement(type, props, ...children) {
    assert.ok(type, "Missing component");
    return typeof type === "function" ? type({ ...props, children }) : { type, props, children };
  },
  Fragment: "group",
  useId: () => "id",
  useState: (v) => [v, () => {}],
  useRef: (current) => ({ current }),
  useEffect() {},
};
react.__esModule = true;
react.default = react;
const cache = {
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  react,
  "react-native": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    ScrollView: "ScrollView",
    TextInput: "TextInput",
    StyleSheet: {},
    Animated: { View: "View", Value: class {} },
    useWindowDimensions: () => ({ width: 394 }),
  },
  "react-native-svg": Object.fromEntries(
    "G ClipPath Path LinearGradient RadialGradient Stop Ellipse Circle Defs Mask Rect"
      .split(" ")
      .map((k) => [k, k]),
  ),
  "./Horizon": {},
};
function load(name) {
  if (name.startsWith("./") && (name.endsWith(".ts") || name.endsWith(".js")))
    name = name.slice(0, -3);
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".tsx", ".ts"].map((ext) => name + ext).find((f) => fs.existsSync(f));
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  const api = {};
  new Function("exports", "require", code)(api, load);
  return (cache[name] = api);
}
const { Robot, MoonLand, MiraMark } = load("./Art");
for (const { id } of load("./SoftPets").MIRA_MASCOTS)
  for (const props of [{}, { busy: true }, { happy: true }]) Robot({ variant: id, ...props });
MoonLand({ wide: false });
MiraMark({});
const screen = JSON.stringify(load("./Welcome").Welcome({}));
for (const t of ["Dein Tag.", "Willkommen zurück", "Google", "Mochi ist startklar. Und du?"])
  assert(screen.includes(t), t);
const { Answer, Question } = load("./Answer");
Question({ text: "Hallo" });
const rich = JSON.stringify(
  Answer({
    text: "# Titel\n\n**Stark**\n\n- Apfel\n- Birne\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n\x60\x60\x60js\nconst a=1;\n\x60\x60\x60",
  }),
);
for (const t of ["Titel", "Stark", "Apfel", "Birne", "const a=1;"]) assert(rich.includes(t), t);
console.log("JSX smoke checks passed");
cache["expo-linear-gradient"] = { LinearGradient: "LinearGradient" };
cache["expo-secure-store"] = { __esModule: true };
cache["expo-crypto"] = require("node:crypto");
cache["react-native"].Modal = "Modal";
const { Library, Dock, useDock, Picture } = load("./Library");
for (const width of [320, 390, 768, 1024]) {
  cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
  const dock = useDock("test", "Apps");
  dock.recent = ["Mira"];
  const initial = JSON.stringify(Library({ dock }));
  for (const word of ["Zuletzt geöffnet", "Alo-Apps", "Apps suchen", "Bearbeiten", "Übungen"])
    assert(initial.includes(word), word);
  dock.query = "not-a-real-alo-app-123";
  const empty = JSON.stringify(Library({ dock, spotlightAccount: { current: () => true } }));
  assert(empty.includes("Keine passende App gefunden."));
  assert(empty.includes("Mit dieser Eingabe überall suchen"));
  assert(empty.includes('"maxLength":100'));
  dock.query = "uebungen";
  const result = JSON.stringify(Library({ dock }));
  assert(result.includes("Übungen") && !result.includes("Marketplace"));
  dock.editing = true;
  assert(JSON.stringify(Library({ dock })).includes("Dein Dock"));
  dock.folders = [{ label: "Gruppe", id: "folder:test", apps: ["Mira", "Training"] }];
  dock.tabs = ["folder:test", "Apps"];
  dock.opened = "folder:test";
  assert(JSON.stringify(Dock({ dock, active: "Mira" })).includes("Gruppe"));
}
console.log("Library, search, folder and editor JSX passed");
const { SpotlightPanel, spotlightQuickEntries } = load("./Spotlight");
const { createSpotlightAccountScope } = load("./spotlight-scope");
const priorNativeModules = cache["react-native"].NativeModules;
const priorKeyboard = cache["react-native"].Keyboard;
let keyboardDismissals = 0;
cache["react-native"].Keyboard = {
  dismiss() {
    keyboardDismissals++;
  },
};
function findSpotlightButton(node, label) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findSpotlightButton(child, label);
      if (hit) return hit;
    }
    return;
  }
  if (!node || typeof node !== "object") return;
  if (node.props?.accessibilityLabel === label) return node;
  for (const child of [node.children, node.props?.children]) {
    const hit = findSpotlightButton(child, label);
    if (hit) return hit;
  }
}
function countSpotlightLabels(node, label) {
  if (Array.isArray(node))
    return node.reduce((sum, child) => sum + countSpotlightLabels(child, label), 0);
  if (!node || typeof node !== "object") return 0;
  return (
    Number(node.props?.accessibilityLabel === label) +
    countSpotlightLabels(node.children?.length ? node.children : node.props?.children, label)
  );
}
const copies = [];
cache["react-native"].NativeModules = {
  AloTextPicker: { copyResult: async (value) => copies.push(value) },
};
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const scope = createSpotlightAccountScope();
    scope.update("spotlight-probe");
    const lease = scope.capture("spotlight-probe");
    const dock = useDock("spotlight-probe", "Apps");
    dock.query = "1+1=";
    const library = Library({ dock, spotlightAccount: lease });
    const json = JSON.stringify(library);
    assert(json.includes("Sofortergebnis"));
    assert(json.includes("Überall suchen"));
    assert(!json.includes("Keine passende App gefunden."));
    findSpotlightButton(library, "Ergebnis kopieren").props.onPress();
    let opened = null;
    const panel = SpotlightPanel({
      query: "Training",
      lease,
      onQuery() {},
      onClose() {},
      onOpen: (id) => (opened = id),
      results: [{ id: "Training", label: "Training", section: "Training & Gesundheit" }],
      renderPicture: () => react.createElement("View", null),
    });
    findSpotlightButton(panel, "Training öffnen").props.onPress();
    assert.equal(opened, "Training");
    const result = JSON.stringify(
      SpotlightPanel({
        query: "90 min in h",
        lease,
        onQuery() {},
        onClose() {},
        onOpen() {},
        results: [],
        renderPicture: () => null,
      }),
    );
    assert(result.includes("1,5 h") && !result.includes("Noch kein passender Treffer."));
    const supported = [
      { id: "Mira", label: "Mira" },
      { id: "Nexus", label: "Nexus" },
      { id: "Health", label: "Gesundheit" },
      { id: "Wecker", label: "Wecker" },
      { id: "Rangliste", label: "Rangliste" },
      { id: "Postfach", label: "Postfach" },
      { id: "Alo News", label: "Alo News" },
    ];
    assert.deepEqual(
      spotlightQuickEntries([...supported].reverse()).map((app) => app.id),
      supported.slice(0, 6).map((app) => app.id),
    );
    assert.deepEqual(spotlightQuickEntries([]), []);
    const quickNavigations = [];
    let example = null;
    const cards = SpotlightPanel({
      query: "",
      lease,
      onQuery: (value) => (example = value),
      onClose() {},
      onOpen: (id) => quickNavigations.push(id),
      results: supported,
      renderPicture: () => react.createElement("View", null),
    });
    const quickLabels = ["Mira", "Nexus Chat", "Gesundheit", "Wecker", "Rangliste", "Postfach"];
    const quickWidths = [];
    for (const label of quickLabels) {
      const tile = findSpotlightButton(cards, label + " öffnen");
      assert(tile, label);
      const style = tile.props.style({ pressed: false });
      quickWidths.push(style.width);
      assert(style.minHeight >= 100);
      tile.props.onPress();
    }
    assert.deepEqual(
      quickNavigations,
      supported.slice(0, 6).map((app) => app.id),
    );
    assert(Math.abs(quickWidths.slice(0, 3).reduce((a, b) => a + b) + 16 - (width - 32)) < 0.1);
    assert(findSpotlightButton(cards, "Wecker öffnen"));
    assert.equal(findSpotlightButton(cards, "Alo News öffnen"), undefined);
    findSpotlightButton(cards, "Nach 2+2 suchen").props.onPress();
    assert.equal(example, "2+2");
    findSpotlightButton(cards, "Nach Training suchen").props.onPress();
    assert.equal(example, "Training");
    const emptySubmit = findSpotlightButton(cards, "Suchergebnisse anzeigen");
    assert.equal(emptySubmit.props.disabled, true);
    const beforeDismiss = keyboardDismissals;
    emptySubmit.props.onPress();
    assert.equal(keyboardDismissals, beforeDismiss);
    const searchSubmit = findSpotlightButton(panel, "Suchergebnisse anzeigen");
    assert.equal(searchSubmit.props.disabled, false);
    searchSubmit.props.onPress();
    assert.equal(keyboardDismissals, beforeDismiss + 1);
    const cardsJson = JSON.stringify(cards);
    for (const text of [
      "Schnell öffnen",
      "Gleich hier erledigen",
      "Was suchst du?",
      light ? "#07689c" : "#9ce4ff",
    ])
      assert(cardsJson.includes(text), text);

    // Native focused search border changes without altering the input or search scope.
    const realState = react.useState;
    let focused = true;
    const searchProps = {
      query: "",
      lease,
      onQuery() {},
      onClose() {},
      onOpen() {},
      results: supported,
      renderPicture: () => null,
    };
    try {
      react.useState = () => [focused, (value) => (focused = value)];
      const current = SpotlightPanel(searchProps);
      assert(
        JSON.stringify(current).includes('"borderColor":"' + (light ? "#07689c" : "#9ce4ff") + '"'),
      );
      findSpotlightButton(current, "Überall suchen").props.onBlur();
      assert.equal(focused, false);
      const blurred = SpotlightPanel(searchProps);
      assert(
        JSON.stringify(blurred).includes('"borderColor":"' + (light ? "#e6e6e6" : "#474747") + '"'),
      );
      findSpotlightButton(blurred, "Überall suchen").props.onFocus();
      assert.equal(focused, true);
    } finally {
      react.useState = realState;
    }
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale: 1.5 });
    const largeText = SpotlightPanel(searchProps);
    const largeWidth = findSpotlightButton(largeText, "Mira öffnen").props.style({
      pressed: false,
    }).width;
    assert(Math.abs(largeWidth * 2 + 8 - (width - 32)) < 0.1);
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const defaultState = react.useState;
    const values = [];
    let at = 0;
    react.useState = (initial) => {
      const index = at++;
      if (!(index in values)) values[index] = initial;
      return [values[index], (value) => (values[index] = value)];
    };
    try {
      findSpotlightButton(
        Library({ dock, spotlightAccount: lease }),
        "Überall suchen",
      ).props.onPress();
      assert.equal(values[1], true);
      at = 0;
      const modal = Library({ dock, spotlightAccount: lease });
      assert(JSON.stringify(modal).includes("1+1="));
      assert.equal(countSpotlightLabels(modal, "Sofortergebnis"), 1);
      findSpotlightButton(modal, "Spotlight schließen").props.onPress();
      assert.equal(values[1], false);
      const copyCount = copies.length;
      opened = null;
      scope.update("other");
      findSpotlightButton(library, "Ergebnis kopieren").props.onPress();
      findSpotlightButton(panel, "Training öffnen").props.onPress();
      assert.equal(copies.length, copyCount);
      assert.equal(opened, null);
      const quickCount = quickNavigations.length;
      const keyboardCount = keyboardDismissals;
      findSpotlightButton(cards, "Mira öffnen").props.onPress();
      findSpotlightButton(cards, "Nach 2+2 suchen").props.onPress();
      searchSubmit.props.onPress();
      assert.equal(quickNavigations.length, quickCount);
      assert.equal(example, "Training");
      assert.equal(keyboardDismissals, keyboardCount);
      assert.equal(SpotlightPanel({ query: "1+1", lease, results: [] }), null);
      scope.update("spotlight-probe");
      assert.equal(SpotlightPanel({ query: "1+1", lease, results: [] }), null);
    } finally {
      react.useState = defaultState;
    }
  }
}
// Keep the input mounted while replacing results, and invalidate old copy/navigation
// callbacks even before React commits the next controlled query.
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const scope = createSpotlightAccountScope();
    scope.update("edit-probe");
    const lease = scope.capture("edit-probe");
    let query = "2+2";
    let opened = null;
    const refs = [];
    let refIndex = 0;
    const previousRef = react.useRef;
    const previousState = react.useState;
    const state = [];
    let stateIndex = 0;
    react.useState = (initial) => {
      const index = stateIndex++;
      if (!(index in state)) state[index] = initial;
      return [
        state[index],
        (value) => (state[index] = typeof value === "function" ? value(state[index]) : value),
      ];
    };
    react.useRef = (initial) => {
      const index = refIndex++;
      if (!(index in refs)) refs[index] = { current: initial };
      return refs[index];
    };
    const props = {
      lease,
      onQuery: (value) => (query = value),
      onClose() {},
      onOpen: (id) => (opened = id),
      renderPicture: () => null,
    };
    function render() {
      refIndex = 0;
      stateIndex = 0;
      return SpotlightPanel({
        ...props,
        query,
        results: query === "Training" ? [{ id: "Training", label: "Training" }] : [],
      });
    }
    try {
      const calculation = render();
      const oldCopy = findSpotlightButton(calculation, "Ergebnis kopieren");
      assert(oldCopy);
      assert(JSON.stringify(calculation).includes("2+2"));
      assert(JSON.stringify(calculation).includes("= "));
      const count = copies.length;
      findSpotlightButton(calculation, "Überall suchen").props.onChangeText("Training");
      oldCopy.props.onPress();
      assert.equal(copies.length, count);
      const training = render();
      assert.equal(findSpotlightButton(training, "Überall suchen").props.value, "Training");
      assert.equal(findSpotlightButton(training, "Sofortergebnis"), undefined);
      assert.equal(findSpotlightButton(training, "Ergebnis kopieren"), undefined);
      assert(!JSON.stringify(training).includes("Ergebnis kopiert."));
      findSpotlightButton(training, "Training öffnen").props.onPress();
      assert.equal(opened, "Training");
      const oldTraining = findSpotlightButton(training, "Training öffnen");
      findSpotlightButton(training, "Überall suchen").props.onChangeText("2+2");
      opened = null;
      oldTraining.props.onPress();
      assert.equal(opened, null);
      const freshCalculation = render();
      oldCopy.props.onPress();
      assert.equal(copies.length, count);
      findSpotlightButton(freshCalculation, "Ergebnis kopieren").props.onPress();
      assert.equal(copies.length, count + 1);
      assert.equal(copies.pop(), "4");
      const before = state[1];
      const field = findSpotlightButton(freshCalculation, "Überall suchen");
      field.props.onChangeText("2+2");
      assert.equal(state[1], before); // A same-query event does not replace results.
      field.props.onChangeText("Training");
      field.props.onChangeText("2+2");
      assert.equal(state[1], before + 2); // Even a batched A -> B -> A invalidates old results.
      const old = findSpotlightButton(freshCalculation, "Ergebnis kopieren");
      old.props.onPress();
      assert.equal(copies.length, count);
      assert(findSpotlightButton(render(), "Ergebnis kopieren"));
    } finally {
      react.useRef = previousRef;
      react.useState = previousState;
    }
  }
}
console.log(
  "Native Spotlight query changes remove stale calculation and reject old result callbacks",
);
// A typed query transfers only on its explicit tap, not on render or submit.
// Keep the modal after failure and consume one successful press per opening.
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const scope = createSpotlightAccountScope();
    scope.update("draft-probe");
    const lease = scope.capture("draft-probe");
    const dock = useDock("draft-probe", "Apps");
    dock.query = "  Frage   an Mira  ";
    const label = "Mira fragen: „Frage an Mira“";
    const calls = [];
    let status = "busy";
    const props = {
      dock,
      spotlightAccount: lease,
      onAskMira: (text, source) => {
        calls.push({ text, source });
        return status;
      },
    };
    const defaultState = react.useState;
    const values = [];
    let at = 0;
    react.useState = (initial) => {
      const index = at++;
      if (!(index in values)) values[index] = initial;
      return [values[index], (value) => (values[index] = value)];
    };
    try {
      const home = Library(props);
      assert.equal(findSpotlightButton(home, label), undefined);
      assert.deepEqual(calls, []);
      findSpotlightButton(home, "Überall suchen").props.onPress();
      at = 0;
      const modal = Library(props);
      const button = findSpotlightButton(modal, label);
      assert(button);
      assert(JSON.stringify(modal).includes("Zum aktuellen Mira-Entwurf hinzufügen"));
      assert.match(button.props.accessibilityHint, /Du sendest selbst/);
      assert(button.props.style({ pressed: false }).minHeight >= 44);
      assert.equal(
        button.props.style({ pressed: false }).backgroundColor,
        light ? "#f1f1f1" : "#181818",
      );
      assert.deepEqual(calls, []);
      findSpotlightButton(modal, "Suchergebnisse anzeigen").props.onPress();
      assert.deepEqual(calls, []);
      button.props.onPress();
      assert.equal(calls.length, 1);
      assert.equal(calls[0].text, "Frage an Mira");
      assert.equal(calls[0].source, lease);
      assert.equal(values[1], true); // Busy: modal stays open.
      at = 0;
      const busyModal = Library(props);
      assert(JSON.stringify(busyModal).includes("Mira ist gerade beschäftigt"));
      status = "too-long";
      findSpotlightButton(busyModal, label).props.onPress();
      assert.equal(values[1], true);
      at = 0;
      const fullModal = Library(props);
      assert(JSON.stringify(fullModal).includes("Dein Mira-Entwurf ist zu voll"));
      status = "ready";
      const success = findSpotlightButton(fullModal, label);
      success.props.onPress();
      assert.equal(values[1], false);
      assert.equal(calls.length, 3);
      success.props.onPress();
      assert.equal(calls.length, 3);
      scope.update("other");
      button.props.onPress();
      assert.equal(calls.length, 3);
      scope.update("draft-probe");
      button.props.onPress();
      assert.equal(calls.length, 3);
    } finally {
      react.useState = defaultState;
    }
  }
}
console.log(
  "Native Spotlight explicit Mira draft, no auto-transfer and stale account at 320/390 passed",
);

const { nativeAppIconStops, nativeMiraMarkStops } = load("./app-icon-colors");
function assertCanonicalMiraMark(tree, light) {
  const shape = metricNodes(MiraMark({ size: 24 }), (node) => node.type === "Path");
  assert.ok(shape.length >= 2);
  const json = JSON.stringify(tree);
  for (const path of shape) assert(json.includes(path.props.d), path.props.d);
  for (const stop of nativeMiraMarkStops(light)) assert(json.includes(stop), stop);
}

for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const quickApps = [
      ["Mira", "Mira"],
      ["Nexus", "Nexus Chat"],
      ["Health", "Gesundheit"],
      ["Wecker", "Wecker"],
      ["Rangliste", "Rangliste"],
      ["Postfach", "Postfach"],
    ];
    for (const [id] of [...quickApps, ["Alo News"]]) {
      const tile = Picture({ id, size: 46 });
      assert.deepEqual(tile.props.colors, nativeAppIconStops(id, light));
      assert.equal(tile.props.style.width, 46);
      assert.equal(tile.props.style.height, 46);
      assert.equal(tile.props.style.borderRadius, 46 * 0.3);
      if (id === "Mira") assertCanonicalMiraMark(tile, light);
    }
    const scope = createSpotlightAccountScope();
    scope.update("icon-probe");
    const lease = scope.capture("icon-probe");
    const dock = useDock("icon-probe", "Apps");
    dock.query = "";
    const savedState = react.useState;
    const values = [];
    let at = 0;
    react.useState = (initial) => {
      const index = at++;
      if (!(index in values)) values[index] = initial;
      return [values[index], (value) => (values[index] = value)];
    };
    try {
      findSpotlightButton(
        Library({ dock, spotlightAccount: lease }),
        "Überall suchen",
      ).props.onPress();
      at = 0;
      const modal = Library({ dock, spotlightAccount: lease });
      for (const [id, label] of quickApps) {
        const tile = findSpotlightButton(modal, label + " öffnen");
        assert(tile, label);
        for (const stop of nativeAppIconStops(id, light))
          assert(JSON.stringify(tile).includes(stop));
      }
      assert(findSpotlightButton(modal, "Wecker öffnen"));
    } finally {
      react.useState = savedState;
    }
  }
}
console.log(
  "Native default Web app icon palette, Mira light/dark and actual 320/390 Spotlight tiles passed",
);

assert.deepEqual(copies, ["2", "2", "2", "2"]);
cache["react-native"].NativeModules = priorNativeModules;
cache["react-native"].Keyboard = priorKeyboard;
appearance = { light: false, haptic: true, sound: true };
console.log(
  "Native Spotlight local results, copy, quick-open layout, keyboard, navigation and theme-width branches passed",
);

// Genuine local metric cards: actual Theme resolution and width/font scale branches.
const { NativeMiraLocalMetricCard, NativeMiraLocalRecipeCard } = load("./NativeMiraLocalTools");
const { answerNativeMiraLocal } = load("./mira-local-turn");
function metricNodes(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((child) => metricNodes(child, predicate));
  if (!node || typeof node !== "object") return [];
  return [
    ...(predicate(node) ? [node] : []),
    ...metricNodes(node.children?.length ? node.children : node.props?.children, predicate),
  ];
}
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    const scope = createSpotlightAccountScope();
    scope.update("metric-probe");
    const account = scope.capture("metric-probe");
    const owner = "metric-probe";
    for (const fontScale of [1, 1.5]) {
      cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale });
      for (const [command, labels, values] of [
        ["1RM 100 kg x 5", ["Geschätztes 1RM", "Quelle"], ["116,67 kg", "Alo-Werkzeug"]],
        [
          "Scheiben 71 kg mit 20 kg Stange",
          ["Pro Seite", "Gesamtgewicht", "Differenz zum Ziel"],
          ["1 Scheiben", "70 kg", "1 kg"],
        ],
        ["2,5 km in m", ["Ergebnis", "Quelle"], ["2500 m", "Alo-Werkzeug"]],
      ]) {
        const previous = { role: "user", localTool: true, content: command };
        const message = {
          role: "assistant",
          localTool: true,
          content: answerNativeMiraLocal(command),
        };
        const card = NativeMiraLocalMetricCard({ previous, message, account, owner });
        const json = JSON.stringify(card);
        for (const text of [
          ...labels,
          ...values,
          "Nur eine Darstellung der Antwort – keine Live-Abfrage.",
        ])
          assert(json.includes(text), text);
        if (command.startsWith("1RM"))
          assert(json.includes("kein tatsächlich gemessener Bestwert"));
        const outer = metricNodes(card, (node) => node.props?.testID === "mira-local-metric-card");
        assert.equal(outer.length, 1);
        assert.equal(outer[0].props.style.backgroundColor, light ? "#f1f1f1" : "#181818");
        assert.equal(outer[0].props.style.minWidth, 0);
        const cells = metricNodes(
          card,
          (node) => node.props?.style?.borderRadius === 16 && node.props.style.flex === 1,
        );
        assert.equal(cells.length, labels.length);
        for (const cell of cells) {
          assert.equal(cell.props.style.minWidth, 0);
          assert.equal(cell.props.style.backgroundColor, light ? "#ffffff" : "#000");
        }
        const rows = metricNodes(
          card,
          (node) => node.props?.style?.flexDirection === "row" && node.props.style.gap === 8,
        );
        assert.equal(rows.length, Math.ceil(labels.length / (fontScale > 1.25 ? 1 : 2)));
        assert.equal(
          NativeMiraLocalMetricCard({
            previous,
            message: { ...message, localTool: undefined },
            account,
            owner,
          }),
          null,
        );
        assert.equal(
          NativeMiraLocalMetricCard({
            previous,
            message: { ...message, content: "Falsch" },
            account,
            owner,
          }),
          null,
        );
        assert.equal(
          NativeMiraLocalMetricCard({ previous, message, account, owner: "other" }),
          null,
        );
      }
    }
    const previous = { role: "user", localTool: true, content: "2+2" };
    const message = { role: "assistant", localTool: true, content: answerNativeMiraLocal("2+2") };
    scope.update("other");
    assert.equal(NativeMiraLocalMetricCard({ previous, message, account, owner }), null);
  }
}
appearance = { light: false, haptic: true, sound: true };
console.log("Native verified local metric cards at 320/390, dark/light and large font passed");

// Actual recipe list card, including ordered expansion via the real Pressable.
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    const scope = createSpotlightAccountScope();
    const owner = "recipe-probe";
    scope.update(owner);
    const account = scope.capture(owner);
    for (const fontScale of [1, 1.5]) {
      cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale });
      const ingredients = ["Mehl", "Wasser", "Salz", "Öl", "Zimt", "Zucker", "Milch", "Kakao"];
      const command =
        "Rezept von 2 auf 4 Portionen:\n" +
        ingredients.map((item, index) => String(index + 1) + " g " + item).join("\n");
      const labels = ingredients.map((item, index) => String((index + 1) * 2) + " g " + item);
      const previous = { role: "user", localTool: true, content: command };
      const message = {
        role: "assistant",
        localTool: true,
        content: answerNativeMiraLocal(command),
      };
      const props = { previous, message, account, owner };
      const savedState = react.useState;
      let expanded = false;
      react.useState = () => [expanded, (updater) => (expanded = updater(expanded))];
      try {
        const card = NativeMiraLocalRecipeCard(props);
        const outer = metricNodes(card, (node) => node.props?.testID === "mira-local-recipe-card");
        assert.equal(outer.length, 1);
        assert.equal(outer[0].props.style.backgroundColor, light ? "#f1f1f1" : "#181818");
        assert.equal(outer[0].props.style.minWidth, 0);
        const itemNodes = (tree) =>
          metricNodes(tree, (node) => node.props?.testID === "mira-local-recipe-item");
        const button = (tree) =>
          metricNodes(tree, (node) => node.props?.accessibilityRole === "button")[0];
        assert.equal(itemNodes(card).length, 4);
        const json = JSON.stringify(card);
        for (const label of labels.slice(0, 4)) assert(json.includes(label), label);
        for (const label of labels.slice(4)) assert(!json.includes(label), label);
        assert(json.includes("Rezept · 4 Portionen"));
        assert(json.includes("Nur eine Darstellung der Antwort – keine Live-Abfrage."));
        assert(json.includes("Weitere 4 anzeigen"));
        assert.equal(button(card).props.accessibilityState.expanded, false);
        assert.equal(button(card).props.style.minHeight, 44);
        button(card).props.onPress();

        const expandedCard = NativeMiraLocalRecipeCard(props);
        const cells = itemNodes(expandedCard);
        assert.equal(cells.length, 8);
        cells.forEach((cell, index) => {
          assert(JSON.stringify(cell).includes(labels[index]), labels[index]);
          assert.equal(cell.props.style.minWidth, 0);
          assert.equal(cell.props.style.backgroundColor, light ? "#ffffff" : "#000");
        });
        assert(JSON.stringify(expandedCard).includes("Weniger anzeigen"));
        assert.equal(button(expandedCard).props.accessibilityState.expanded, true);
        button(expandedCard).props.onPress();
        assert.equal(itemNodes(NativeMiraLocalRecipeCard(props)).length, 4);
        assert.equal(
          NativeMiraLocalRecipeCard({ ...props, message: { ...message, content: "Falsch" } }),
          null,
        );
        assert.equal(
          NativeMiraLocalRecipeCard({ ...props, message: { ...message, localTool: undefined } }),
          null,
        );
        assert.equal(NativeMiraLocalRecipeCard({ ...props, owner: "other" }), null);
        // An old expansion callback cannot reveal hidden ingredients after synchronous revocation.
        const oldScope = createSpotlightAccountScope();
        oldScope.update(owner);
        const oldProps = { ...props, account: oldScope.capture(owner) };
        const originalElement = react.createElement;
        let oldChild;
        let oldCard;
        try {
          react.createElement = (type, childProps, ...children) => {
            if (type?.name === "RecipeList") oldChild = { type, props: childProps };
            return originalElement(type, childProps, ...children);
          };
          oldCard = NativeMiraLocalRecipeCard(oldProps);
        } finally {
          react.createElement = originalElement;
        }
        assert(oldChild);
        assert.equal(expanded, false);
        oldScope.update("different-owner");
        assert.equal(oldChild.type(oldChild.props), null);
        button(oldCard).props.onPress();
        assert.equal(expanded, false);
        oldScope.update(owner);
        assert.equal(oldChild.type(oldChild.props), null);
        button(oldCard).props.onPress();
        assert.equal(expanded, false);
        assert.equal(NativeMiraLocalRecipeCard(oldProps), null);
      } finally {
        react.useState = savedState;
      }
    }
    const previous = {
      role: "user",
      localTool: true,
      content: "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser",
    };
    const message = {
      role: "assistant",
      localTool: true,
      content: answerNativeMiraLocal(previous.content),
    };
    const props = { previous, message, account, owner };
    const short = NativeMiraLocalRecipeCard(props);
    assert.equal(
      metricNodes(short, (node) => node.props?.testID === "mira-local-recipe-item").length,
      2,
    );
    assert.equal(
      metricNodes(short, (node) => node.props?.accessibilityRole === "button").length,
      0,
    );
    scope.update("other");
    assert.equal(NativeMiraLocalRecipeCard(props), null);
    scope.update(owner);
    assert.equal(NativeMiraLocalRecipeCard(props), null);
  }
}
appearance = { light: false, haptic: true, sound: true };
console.log("Native verified local recipe cards at 320/390, dark/light and large font passed");

cache["./client"] = { db: {} };
cache["./nexus-data"] = {};
const { News } = load("./News");
const oldNewsKeyboard = cache["react-native"].Keyboard;
cache["react-native"].Keyboard = { dismiss() {} };
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale: 1 });
    const owner = "8d052068-4412-4c59-a10b-6dca5acba412";
    const scope = createSpotlightAccountScope();
    scope.update(owner);
    const account = scope.capture(owner);
    const dock = useDock(owner, "Apps");
    dock.query = "alo news";
    assert(dock.ids.has("Alo News"));
    let opened = null;
    const go = (id) => (opened = id);
    const library = Library({ dock, go, spotlightAccount: account });
    findSpotlightButton(library, "Alo News öffnen").props.onPress();
    assert.equal(opened, "Alo News");
    dock.query = "";
    let cc = 0;
    const header = Library({ dock, go, spotlightAccount: account, controls: () => cc++ });
    const encodedHeader = JSON.stringify(header);
    assert(encodedHeader.indexOf("Alo News öffnen") < encodedHeader.indexOf("Postfach öffnen"));
    assert(!findSpotlightButton(header, "Kontrollzentrum"));
    const settingsHeader = findSpotlightButton(header, "Einstellungen");
    assert(settingsHeader);
    settingsHeader.props.onLongPress();
    settingsHeader.props.onAccessibilityAction({ nativeEvent: { actionName: "controlCenter" } });
    assert.equal(cc, 2);
    settingsHeader.props.onPress();
    assert.equal(opened, "Einstellungen");
    const panel = SpotlightPanel({
      query: "news",
      lease: account,
      onQuery() {},
      onClose() {},
      onOpen: go,
      results: [{ id: "Alo News", label: "Alo News", section: "KI & Kommunikation" }],
      renderPicture: () => react.createElement("View", null),
    });
    opened = null;
    findSpotlightButton(panel, "Alo News öffnen").props.onPress();
    assert.equal(opened, "Alo News");
    dock.pins = [];
    dock.editing = true;
    let saved = null;
    dock.save = (pins) => (saved = pins);
    findSpotlightButton(
      Library({ dock, go, spotlightAccount: account }),
      "Alo News ins Dock",
    ).props.onPress();
    assert.deepEqual(saved, ["Alo News"]);
    const news = News({ uid: owner, account, go });
    const json = JSON.stringify(news);
    assert(json.includes("Alo-Updates") && json.includes("Sieben Events"));
    assert(json.includes("Kein KI-Aufruf.") && json.includes("noch nicht verfügbar"));
    assert(!json.includes("Artikel erstellen lassen"));
    if (width >= 360) assertCanonicalMiraMark(news, light);
    findSpotlightButton(news, "Postfach").props.onPress();
    assert.equal(opened, "Postfach");
    const defaultState = react.useState;
    const values = ["ostern", "event", true, { owner, items: [], status: "ready" }, 0];
    let at = 0;
    react.useState = (initial) => [at < values.length ? values[at++] : initial, () => {}];
    try {
      const filtered = JSON.stringify(News({ uid: owner, account, go }));
      assert(filtered.includes("Alo-Updates suchen") && filtered.includes("Sieben Events"));
      assert(!filtered.includes("Spotlight rechnet"));
    } finally {
      react.useState = defaultState;
    }
    scope.update(null);
    assert.equal(News({ uid: owner, account, go }), null);
    scope.update(owner);
    assert.equal(News({ uid: owner, account, go }), null);
  }
}
cache["react-native"].Keyboard = oldNewsKeyboard;
appearance = { light: false, haptic: true, sound: true };
console.log(
  "Native News Library, Dock, Spotlight, account epoch and 320/390 dark/light JSX branches passed",
);

const inbox = JSON.stringify(load("./Inbox").Inbox({ uid: "test" }));
for (const word of ["Einladungen", "Anrufe", "Updates", "Freunde hinzufügen"])
  assert(inbox.includes(word), word);
console.log("Inbox JSX passed");

cache["react-native"].Platform = { OS: "android", Version: 34 };
cache["react-native"].NativeModules = { AloHealth: { readSelectedToday: async () => ({}) } };
const { Health } = load("./Health");
const originalState = react.useState;
for (const width of [320, 394, 768]) {
  cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
  for (const [tab, word] of [
    "Dein Tag",
    "Schrittziel",
    "Schlafschuld",
    "Fitness & Erholung",
    "Ausgewählte heutige Werte laden",
  ].entries()) {
    const today = load("./health-data").localDay();
    const values = [
      tab,
      [
        {
          day: today,
          steps: 4000,
          active_kcal: 270,
          sleep_min: 430,
          weight_kg: null,
          source: "manual",
        },
      ],
      "",
      today,
      true,
      8000,
    ];
    let index = 0;
    react.useState = (initial) => [index < values.length ? values[index++] : initial, () => {}];
    const screen = JSON.stringify(
      Health({ uid: "test", account: { owner: "test", epoch: 1, current: () => true } }),
    );
    assert(screen.includes(word), word);
    if (tab === 3) assert(screen.includes("Gelenke & Belastung"));
  }
}
react.useState = originalState;
console.log("Health tabs JSX passed");
{
  const { SleepOverview, SleepGoal } = load("./Health");
  const { sleepDebtHours, buildSleepWeek, sleepChartScale } = load("./sleep-week");
  const day = "2027-01-02";
  const days = buildSleepWeek({}, new Date(day + "T12:00:00"));
  assert.equal(days[0].date, "2026-12-27");
  assert.equal(days[6].date, day);
  assert.equal(sleepChartScale(days), 8);
  assert.equal(sleepDebtHours([365, 600]), 1.9);
  const previous = appearance;
  for (const light of [false, true])
    for (const width of [320, 390, 768]) {
      appearance = { ...previous, light };
      cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
      let opened = false,
        selected = 0;
      const find = (tree, label) =>
        metricNodes(tree, (n) => n.props?.accessibilityLabel === label)[0];
      const empty = SleepOverview({
        day,
        week: [{ day, sleep_min: 0 }],
        openEntry: () => (opened = true),
      });
      assert(!JSON.stringify(empty).includes("von 7 Tagen"));
      find(empty, "Schlaf erfassen").props.onPress();
      assert(opened);
      const chart = SleepOverview({
        day,
        week: [
          { day, sleep_min: 540 },
          { day: "2026-12-27", sleep_min: 360 },
          { day: "2026-12-28", sleep_min: 0 },
        ],
      });
      const text = JSON.stringify(chart);
      assert(text.includes("2 von 7 Tagen · Skala 0–12 h"));
      assert(text.includes("Ø 7,5 h · 2 Nächte erfasst"));
      assert(text.includes("Aufholen mit einer längeren Nacht"));
      assert.equal(text.match(/Keine Dauer eingetragen/g).length, 5);
      assert(find(chart, days[0].fullLabel + ": 6 h"));
      assert(find(chart, days[6].fullLabel + ": 9 h"));
      const goal = SleepGoal({ steps: 9000, goal: 8000, save: (v) => (selected = v) });
      assert.equal(
        find(goal, "Tagesfortschritt zum Schritt-Ziel").props.accessibilityValue.now,
        8000,
      );
      assert(find(goal, "8000 Schritte als Ziel").props.accessibilityState.selected);
      find(goal, "12000 Schritte als Ziel").props.onPress();
      assert.equal(selected, 12000);
      assert(
        JSON.stringify(SleepGoal({ steps: 0, goal: 8000 })).includes("Ziel-Fortschritt unbekannt"),
      );
    }
  appearance = previous;
  console.log(
    "Sleep: year boundary, missing nights, scale, debt, entry and goal actions at 320/390/768 both themes passed",
  );
}
{
  const { NativeHealthSettings, WatchPreferences } = load("./Health");
  const blocks = load("./MarketBlocks"),
    original = blocks.useLocal,
    theme = appearance;
  try {
    for (const light of [false, true])
      for (const width of [320, 390, 768]) {
        appearance = { ...theme, light };
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        let current = true,
          closed = false;
        const account = { owner: "u", epoch: 1, current: () => current };
        const props = { account, uid: "u", close: () => (closed = true) };
        const saved = new Map();
        blocks.useLocal = (k, init, valid) => [
          saved.get(k) ?? init,
          (v) => {
            assert(valid(v));
            saved.set(k, v);
          },
          true,
        ];
        const screen = NativeHealthSettings(props);
        const tree = JSON.stringify(screen);
        for (const label of [
          "Alo Health",
          "Health Connect öffnen",
          "Werte manuell erfassen",
          "Galaxy Watch",
          "Apple Watch",
          "Pixel Watch",
          "Garmin",
          "Fitbit",
          "Andere",
          "Uhr merken",
          "Datei importieren",
        ])
          assert(tree.includes(label), label);
        assert(!tree.includes("Dein Tag"));
        screen.props.onRequestClose();
        assert(closed);
        const press = (node, label) =>
          metricNodes(node, (n) => n.props?.accessibilityLabel === label)[0].props.onPress();
        press(screen, "Uhr merken");
        assert.deepEqual(saved.get("health.watch.u"), ["galaxy"]);
        const withWatch = WatchPreferences(props);
        assert(JSON.stringify(withWatch).includes("Samsung Health"));
        current = false;
        press(withWatch, "Gerät entfernen");
        assert.deepEqual(saved.get("health.watch.u"), ["galaxy"]);
        current = true;
        press(WatchPreferences(props), "Gerät entfernen");
        assert.deepEqual(saved.get("health.watch.u"), []);
      }
  } finally {
    blocks.useLocal = original;
    appearance = theme;
  }
  console.log(
    "Health settings: six brand choices, manual entry, back, removal and stale account at 320/390/768 both themes passed",
  );
}
// Verify the storage transition from the old pin array without touching real accounts.
async function verifyGymWork() {
  const { gymCall, NativeGym } = load("./NativeGym");
  const { workPrompt, NativeWork, savedRepository } = load("./NativeWork");
  const { monthDayRange, mondayFirstMonthGrid, gymDateJump } = load("./gym-calendar");
  const account = { owner: "u", epoch: 1, current: () => active };
  let active = true;
  const log = [];
  const day = "2024-02-29",
    range = monthDayRange(new Date(2024, 1, 1, 12));
  const fake = {
    auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
    rpc: async (name, args) => {
      log.push([name, args]);
      return { data: name === "gym_get_visits" ? [day] : null };
    },
  };
  const call = (value, visit) => gymCall(fake, account, "u", () => active, value, visit);
  assert.equal(mondayFirstMonthGrid(new Date(2024, 1, 1, 12))[31], day);
  assert(!gymDateJump("2024-02-30", day));
  assert.deepEqual(await call(range), [day]);
  assert.deepEqual(log[0], ["gym_get_visits", { p_start: "2024-02-01", p_end: day }]);
  for (const flag of [true, false]) {
    await call(day, flag);
    assert.deepEqual(log.at(-1), ["gym_set_visit", { p_day: day, p_attended: flag }]);
  }
  await assert.rejects(call("2099-12-31", true));
  const pending = call(day, true);
  active = false;
  await assert.rejects(pending);
  assert.equal(log.length, 3);
  active = true;
  const pref = { user_id: "u", key: "alo-code-repository", value: "test/repo" };
  const store = {
    auth: fake.auth,
    from(table) {
      assert.equal(table, "alo_account_preferences");
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        limit: async () => ({ data: [pref] }),
      };
    },
  };
  assert.equal(await savedRepository(store, "u", () => true), "test/repo");
  pref.value = "https://invalid.example/path";
  assert.equal(await savedRepository(store, "u", () => true), null);
  pref.value = "test/repo";
  pref.user_id = "other";
  assert.equal(await savedRepository(store, "u", () => true), null);
  assert(workPrompt("code", "Beispiel", ["planen"]).includes("## Planen"));
  assert.throws(() => workPrompt("agent", " ", []));
  assert.throws(() => workPrompt("code", "X".repeat(6000), []));
  const rn = cache["react-native"],
    svg = cache["react-native-svg"],
    before = appearance,
    prev = rn.KeyboardAvoidingView;
  const api = load("./mira-request"),
    ask = api.askMira,
    original = react.useState,
    ref = react.useRef;
  try {
    rn.KeyboardAvoidingView = "KeyboardAvoidingView";
    svg.Ellipse = "Ellipse";
    for (const light of [false, true])
      for (const width of [320, 390, 768]) {
        appearance = { ...before, light };
        rn.useWindowDimensions = () => ({ width, height: 800 });
        const gym = NativeGym({ uid: "u", account, today: day });
        assert(JSON.stringify(gym).includes("Gym-Besuche"));
        assert.equal(
          metricNodes(gym, (n) => n.props?.accessibilityLabel?.includes("Status unbekannt")).length,
          29,
        );
        for (const mode of ["agent", "code"]) {
          const tree = NativeWork({ mode, uid: "u", account });
          assert(
            JSON.stringify(tree).includes(
              mode === "agent" ? "Was soll ich erledigen?" : "Woran arbeiten wir?",
            ),
          );
        }
      }
    const slots = [],
      refs = [];
    let i,
      j,
      calls = 0;
    react.useState = (initial) => {
      const index = i++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], (v) => (slots[index] = typeof v === "function" ? v(slots[index]) : v)];
    };
    react.useRef = (value) => (refs[j++] ??= { current: value });
    const render = () => {
      i = j = 0;
      return NativeWork({ mode: "agent", uid: "u", account });
    };
    const find = (label) =>
      metricNodes(render(), (n) => n.props?.accessibilityLabel === label)[0].props;
    api.askMira = async () => {
      calls++;
      return "Beispielantwort";
    };
    find("Dein Auftrag").onChangeText("Plane eine Woche");
    find("Auftrag starten").onPress();
    assert.equal(calls, 0);
    const cancelled = find("Starten").onPress;
    find("Abbrechen").onPress();
    await cancelled();
    assert.equal(calls, 0);
    find("Auftrag starten").onPress();
    const start = find("Starten").onPress;
    await Promise.all([start(), start()]);
    assert.equal(calls, 1);
    assert(JSON.stringify(render()).includes("Beispielantwort"));
    find("Dein Auftrag").onChangeText("1RM 60 kg x 5");
    find("Auftrag starten").onPress();
    assert(JSON.stringify(render()).includes("Keine KI-Anfrage"));
    await find("Starten").onPress();
    assert.equal(calls, 1);
  } finally {
    rn.KeyboardAvoidingView = prev;
    appearance = before;
    api.askMira = ask;
    react.useState = original;
    react.useRef = ref;
  }
  console.log(
    "Gym date, scoped reads/writes, agent and code scenes, skill selection, confirmation and double tap passed",
  );
}

async function verifyRecovery() {
  const { readRecovery, RecoveryCard } = load("./NativeRecovery");
  const uid = "owner";
  let active = true,
    owner = uid,
    failed = false,
    reads = 0;
  const row = {
    id: "one",
    user_id: uid,
    exercise_id: "pushup",
    created_at: new Date().toISOString(),
    count: 20,
  };
  let data = [row];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
    from(name) {
      assert.equal(name, "workouts");
      return {
        select(fields) {
          assert.equal(fields, "id,user_id,created_at,exercise_id,count");
          return this;
        },
        eq(k, v) {
          assert.deepEqual([k, v], ["user_id", uid]);
          return this;
        },
        gte(k, v) {
          assert.equal(k, "created_at");
          assert.equal(new Date(v).getHours(), 0);
          return this;
        },
        lte() {
          return this;
        },
        order() {
          return this;
        },
        range(from, to) {
          reads++;
          return { data: data.slice(from, to + 1), error: failed };
        },
      };
    },
  };
  const read = () => readRecovery(client, uid, () => active);
  const week = await read();
  assert.equal(week.length, 7);
  assert.deepEqual(week[6].loads, { wrist: 2, shoulder: 2, elbow: 2, core: 2 });
  assert(week.every((d) => d.soreness === null));
  data = Array.from({ length: 501 }, (_, n) => ({ ...row, id: String(n), exercise_id: "squat" }));
  assert.deepEqual((await read())[6].loads, { wrist: 0, shoulder: 0, elbow: 0, core: 3 });
  assert.equal(reads, 3);
  data = [];
  assert.deepEqual(await read(), []);
  failed = true;
  await assert.rejects(read);
  failed = false;
  for (const invalid of [
    [row, row],
    [{ ...row, user_id: "other" }],
    [{ ...row, count: -1 }],
    [{ ...row, created_at: "invalid" }],
  ]) {
    data = invalid;
    await assert.rejects(read);
  }
  owner = "other";
  const before = reads;
  await assert.rejects(read);
  owner = uid;
  const pending = read();
  active = false;
  assert.equal(await pending, null);
  assert.equal(reads, before);
  const theme = appearance,
    original = react.useState;
  try {
    for (const light of [false, true])
      for (const width of [320, 390, 768]) {
        appearance = { ...theme, light };
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        let expanded = false;
        react.useState = (initial) =>
          typeof initial === "boolean" ? [expanded, (v) => (expanded = v)] : original(initial);
        const card = RecoveryCard({ week });
        const labels = metricNodes(card, (n) => n.props?.accessibilityLabel).map(
          (n) => n.props.accessibilityLabel,
        );
        assert.equal(labels.filter((x) => x.endsWith("Belastungseinheiten")).length, 7);
        assert(labels.includes(week[6].day + ": 8 Belastungseinheiten"));
        for (const joint of ["Handgelenk", "Schulter", "Ellbogen", "Rumpf"])
          assert(labels.some((x) => x.startsWith(joint + ",") && x.endsWith("Trend: steigend")));
        const details = "Berechnung & Datenstand";
        metricNodes(card, (n) => n.props?.accessibilityLabel === details)[0].props.onPress();
        assert(JSON.stringify(RecoveryCard({ week })).includes("Lokale Selbsteinschätzungen"));
        assert(JSON.stringify(RecoveryCard({ week: [] })).includes("Noch keine Daten"));
        let retried = false;
        const error = RecoveryCard({ failed: true, retry: () => (retried = true) });
        metricNodes(error, (n) => n.props?.accessibilityRole === "button")[0].props.onPress();
        assert(retried);
      }
  } finally {
    appearance = theme;
    react.useState = original;
  }
  console.log(
    "Recovery: paged account reads, stale owner, load, trend, empty/error, retry and details at 320/390/768 both themes passed",
  );
}

async function verifyWatchFileImport() {
  const { WatchFileImport } = load("./Health");
  const rn = cache["react-native"],
    client = cache["./client"];
  const native = rn.NativeModules,
    db = client.db,
    { useState, useRef, useEffect } = react;
  let file = "2026-01-01,680\n2026-01-02,221",
    live = true,
    refresh = 0;
  const writes = [],
    slots = [],
    refs = [];
  let index, ref, cleanup;
  try {
    rn.NativeModules = { AloTextPicker: { pick: async () => file } };
    client.db = {
      auth: { getSession: async () => ({ data: { session: { user: { id: "u" } } } }) },
      from: () => ({
        upsert: ({ day }) => {
          writes.push(day);
          return {
            select: () => ({
              single: async () => (writes.length === 2 ? { error: true } : { data: { day } }),
            }),
          };
        },
      }),
    };
    react.useState = (initial) => {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], (v) => (slots[i] = v)];
    };
    react.useRef = (current) => (refs[ref++] ??= { current });
    react.useEffect = (fn) => {
      cleanup ??= fn();
    };
    function render() {
      index = ref = 0;
      return WatchFileImport({
        uid: "u",
        account: { owner: "u", current: () => live },
        refresh: () => refresh++,
      });
    }
    const button = (label) =>
      metricNodes(render(), (n) => n.props?.accessibilityLabel === label)[0]?.props.onPress;
    const pick = "Datei importieren",
      save = "Im Alo-Konto speichern";
    assert(!button(save));
    await button(pick)();
    assert(JSON.stringify(render()).includes("680 Schritte"));
    const stale = button(save);
    button("Verwerfen")();
    await stale();
    assert(!button(save));
    await button(pick)();
    assert.equal(writes.length, 0);
    const confirm = button(save);
    await Promise.all([confirm(), confirm()]);
    assert.deepEqual(writes, ["2026-01-01", "2026-01-02"]);
    assert(!JSON.stringify(render()).includes("680 Schritte"));
    assert(JSON.stringify(render()).includes("221 Schritte"));
    await button(save)();
    assert.deepEqual(writes, ["2026-01-01", "2026-01-02", "2026-01-02"]);
    assert.equal(refresh, 2);
    assert(!button(save));
    file = null;
    await button(pick)();
    assert(!button(save));
    file = "123";
    const pending = button(pick)();
    live = false;
    await pending;
    assert(!button(save));
    console.log(
      "Watch file UI: discard, stale callbacks, confirmation, double tap, partial retry and account switch passed",
    );
  } finally {
    cleanup?.();
    Object.assign(react, { useState, useEffect, useRef });
    rn.NativeModules = native;
    client.db = db;
  }
}

async function dockStorageTest() {
  const saved = new Map([
    ["dock.one", '["Health","Nexus"]'],
    ["dock.bad", "{"],
  ]);
  const vault = cache["expo-secure-store"];
  vault.getItemAsync = async (key) => saved.get(key);
  vault.setItemAsync = async (key, value) => saved.set(key, value);
  cache["react-native"].Alert = { alert() {} };
  async function mount(uid) {
    const values = [],
      refs = [];
    let index = 0,
      first = true;
    react.useState = (init) => {
      const i = index++;
      if (first) values[i] = init;
      return [values[i], (v) => (values[i] = v)];
    };
    react.useEffect = (fn) => {
      if (first) fn();
    };
    react.useRef = (value) => (refs[index++] ??= { current: value });
    function render() {
      index = 0;
      return useDock(uid, "Apps");
    }
    render();
    first = false;
    await new Promise((resolve) => setImmediate(resolve));
    return render();
  }
  const a = await mount("one");
  assert.deepEqual(a.pins, ["Health", "Nexus"]);
  assert.equal(a.label("Health"), "Gesundheit");
  a.save(["folder:demo"], [{ id: "folder:demo", label: "Meine Apps", apps: ["Health", "Nexus"] }]);
  await new Promise((resolve) => setImmediate(resolve));
  const again = await mount("one");
  assert.equal(again.label("folder:demo"), "Meine Apps");
  assert.deepEqual(again.tabs, ["folder:demo", "Apps"]);
  assert.deepEqual((await mount("two")).folders, []);
  const corrupt = await mount("bad");
  assert.equal(corrupt.ready, false);
  corrupt.save(["Mira"]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(saved.get("dock.bad"), "{");
  console.log("Legacy pins, folder persistence, account isolation and damaged storage passed");
}
const { ChatHistory } = load("./Mira");
const store = { ready: true, sessions: [] };
assert(JSON.stringify(ChatHistory({ store })).includes("Erstes Gespräch beginnen"));
store.sessions.push({
  id: "a",
  title: "Erkläre mir die Straße",
  folder: "Reise",
  pinned: true,
  at: Date.now(),
  messages: [
    { role: "user", content: "Wo ist die Straße?" },
    { role: "assistant", content: "Berlin" },
  ],
});
const view = JSON.stringify(ChatHistory({ store }));
for (const word of [
  "Angeheftet",
  "Reise",
  "Gesprächsaktivität",
  "Mira: Berlin",
  "Straße",
  "Mit Trainingsplan",
])
  assert(view.includes(word), word);
console.log("Mira history rendering passed");
cache["expo-speech-recognition"] = { useSpeechRecognitionEvent() {} };
cache["expo-speech"] = {};
const { Picker, Conversation } = load("./Composer");
const picker = JSON.stringify(Picker({ anchor: { x: 18, y: 500 } }));
assert(picker.includes("Dateien vom Gerät") && picker.includes("Werkzeuge"));
const voice = JSON.stringify(Conversation({}));
const shell = fs.readFileSync("index.js", "utf8");
assert.match(shell, /import { MiraMark } from "\.\/Art";/);
assert.equal(shell.match(/<MiraMark size={26\.4} \/>/g)?.length, 1);
const seasonalHeaderSource = fs.readFileSync("NativeMiraSeasonHeader.js", "utf8");
assert.match(seasonalHeaderSource, /import { MiraMark } from "\.\/Art";/);
assert.equal(
  seasonalHeaderSource.match(/<MiraMark size={26\.4} seasonalStops={palette\?\.stops} \/>/g)
    ?.length,
  1,
);
assert.doesNotMatch(seasonalHeaderSource, /<Robot\b/);
assert.doesNotMatch(shell, /<Robot\b/);
const miraSettingsSource = fs.readFileSync("NativeMiraSettings.js", "utf8");
assert.match(shell, /<NativeMiraSettings\b/);
assert.match(shell, /onMascot={chooseMascot}/);
assert.match(miraSettingsSource, /localReady && <SelectedCompanion selected={mascot} \/>/);
assert.match(miraSettingsSource, /<Pets\s+selected={mascot}/);
assert.match(miraSettingsSource, /if \(current\(\) && localReady\) onMascot\(pet\);/);
const { SelectedCompanion, Pets } = load("./Welcome");
const { Sidebar } = load("./Mira");
const mascots = load("./SoftPets").MIRA_MASCOTS;
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const width of [320, 390]) {
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale: 1 });
    assertCanonicalMiraMark(MiraMark({ size: 26.4 }), light);
    assertCanonicalMiraMark(
      Sidebar({ visible: true, close() {}, go() {}, open() {}, busy: false }),
      light,
    );
    for (const phase of ["connecting", "listening", "thinking", "speaking", "idle", "error"]) {
      const initialState = react.useState;
      let at = 0;
      react.useState = (v) => [at++ === 0 ? phase : v, () => {}];
      try {
        const dialog = Conversation({});
        assertCanonicalMiraMark(dialog, light);
      } finally {
        react.useState = initialState;
      }
    }
    for (const { id, label } of mascots) {
      const preview = SelectedCompanion({ selected: id });
      assert.equal(preview.props.testID, "mira-personal-companion");
      assert.equal(preview.props.style.backgroundColor, light ? "#f1f1f1" : "#181818");
      const content = JSON.stringify(preview);
      assert(content.includes("Dein Begleiter") && content.includes(label));
      const companion = JSON.stringify(Robot({ variant: id, width: 44, happy: true }));
      const mascotPaths = metricNodes(
        Robot({ variant: id, width: 44, happy: true }),
        (node) => node.type === "Path",
      );
      assert.ok(mascotPaths.length && companion.includes(mascotPaths[0].props.d));
      assert(content.includes(mascotPaths[0].props.d));
      let picked = "";
      const picker = Pets({ selected: id, pick: (value) => (picked = value) });
      const selected = metricNodes(
        picker,
        (node) => node.props?.accessibilityState?.selected === true,
      );
      assert.equal(selected.length, 1);
      selected[0].props.onPress();
      assert.equal(picked, id);
    }
    assert.equal(SelectedCompanion({ selected: "unknown" }), null);
  }
}
appearance = { light: false, haptic: true, sound: true };
console.log(
  "Canonical Mira brand and all 11 personal companion previews at 320/390 dark/light passed",
);

for (const label of ["Transkript", "Zum Mira-Chat zurückkehren", "Mikrofon wird verbunden"])
  assert(voice.includes(label), label);
const { VoiceIsland, Transcript } = load("./VoiceDisplay");
for (const phase of ["connecting", "listening", "thinking", "speaking", "idle", "error"]) {
  const island = JSON.stringify(VoiceIsland({ phase }));
  assert(island.includes("Gespräch mit Mira beenden") && !island.includes("undefined"));
}
const log = JSON.stringify(
  Transcript({
    lines: [
      { who: "Du", value: "Frage" },
      { who: "Mira", value: "Antwort aus Berlin" },
    ],
    said: 8,
  }),
);
assert(log.includes('"aus"') && log.includes("Berlin") && log.includes("Frage"));
console.log("Mira picker, voice dialog, island and transcript JSX passed");
cache["./skies.json"] = require("./skies.json");
Object.assign(cache["react-native"], {
  Switch: "Switch",
  PanResponder: { create: () => ({ panHandlers: {} }) },
  useColorScheme: () => "dark",
});
Object.assign(cache["react-native-svg"], { Polygon: "Polygon", SvgXml: "SvgXml" });
const { Control, SpaceHero, useControl } = load("./Control");
const settings = useControl("demo", { owner: "demo", current: () => true });
// This synchronous JSX harness does not mount hook effects. The lifecycle and
// revoked-account guard are covered separately in native-spaces-view-test.cjs.
const viewSettings = { ...settings, current: () => true, ready: true };
for (const width of [320, 394, 768]) {
  cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
  for (const [panel, words] of [
    ["Kontrollzentrum", ["Gespräch mit Mira", "Automatisch", "Töne", "Alo Universum"]],
    ["Zeiten", ["07:00", "Automatisch wechseln", "Speichern"]],
    ["Werkzeuge/Spaces", ["Alo Spaces", "Aktiv: Alltag", "Dashboard öffnen"]],
    ["Werkzeuge/Spaces/Zeiten", ["07:00", "Automatisch wechseln", "Speichern"]],
    [
      "Alo Universum",
      [
        "Mira",
        "Training",
        "Nexus",
        "Spiele",
        "Health",
        "Dashboard",
        "Marketplace",
        "Universum drehen",
      ],
    ],
  ]) {
    const output = JSON.stringify(
      Control({
        control: { ...viewSettings, panel },
        uid: "demo",
        level: 5,
        voice: "Mikrofon ist an",
      }),
    );
    for (const word of words) assert(output.includes(word), word);
  }
  for (const active of ["school", "gym", "gaming", "night"]) {
    const output = JSON.stringify(SpaceHero({ control: { ...settings, active }, name: "Demo" }));
    assert(output.includes("<svg") && output.includes("Demo"));
  }
}
let held = 0;
const mini = VoiceIsland({ phase: "listening", controls: () => held++ });
assert.equal(mini.children[0].props.delayLongPress, 480);
mini.children[0].props.onLongPress();
assert.equal(held, 1);
console.log("Control center, long press, times, dashboard backgrounds and universe JSX passed");
const { Universe } = load("./Universe");
const { PLANETS } = load("./universe");
let visits = 0;
function findButton(node, label) {
  if (!node || typeof node !== "object") return;
  if (node.props?.accessibilityLabel === label) return node;
  for (const child of (node.children || []).flat()) {
    const match = findButton(child, label);
    if (match) return match;
  }
}
for (const p of PLANETS.filter((p) => load("./Library").dockIcons[p.name])) {
  let i = 0;
  react.useState = (init) => [i++ === 2 ? p.id : init, () => {}];
  const tree = Universe({
    uid: "demo",
    feedback: { sound: false, tap() {} },
    visit: (name) => {
      assert.equal(name, p.name);
      visits++;
    },
  });
  findButton(tree, p.name).props.onPress();
}
react.useState = originalState;
assert(PLANETS.some((p) => p.name === "Werkzeuge" && load("./Library").dockIcons[p.name]));
assert(PLANETS.some((p) => p.name === "Wecker" && load("./Library").dockIcons[p.name]));
assert.equal(visits, 11);
console.log("Eleven selected planet destinations including the real Tools and Wecker apps passed");
const themed = load("./Theme");
const { morning } = load("./palette");
const input = {
  style: { color: "white", backgroundColor: "#222222" },
  placeholderTextColor: "#bbb",
  value: "Test",
};
for (const light of [false, true, false]) {
  appearance = { light, haptic: !light, sound: !light };
  const field = themed.TextInput(input);
  assert.equal(field.props.value, "Test");
  assert.equal(field.props.style.color, light ? "#161616" : "white");
  assert.equal(field.props.placeholderTextColor, light ? "#585858" : "#bbb");
  const action = themed.Pressable({
    style: ({ pressed }) => [{ backgroundColor: pressed ? "#181818" : "#242424" }],
  });
  assert.equal(
    action.props.style({ pressed: true })[0].backgroundColor,
    light ? "#f1f1f1" : "#181818",
  );
  assert.equal(!!action.props.android_disableSound, light);
  const gradient = themed.LinearGradient({ colors: ["#233d4a", "#192b3c"] });
  assert.equal(gradient.props.colors[0], light ? "#c9e6ff" : "#233d4a");
  assert.equal(
    themed.Text({ originalColors: true, style: { color: "white" } }).props.style.color,
    "white",
  );
  const saved = JSON.stringify(ChatHistory({ store }));
  assert(saved.includes(light ? "#161616" : "#fafafa"));
  const answer = JSON.stringify(Question({ text: "Mira" }));
  assert(answer.includes(light ? "#deedfa" : "#344451"));
  const sky = JSON.stringify(MoonLand({ wide: false, palette: light ? morning : undefined }));
  assert(sky.includes(light ? "#6f92c9" : "#0b1b30"));
}
console.log("Dark/light/dark transitions, field value, controls, Mira bubbles and scene passed");
const market = JSON.stringify(load("./Marketplace").Marketplace({ uid: "u" }));
for (const word of [
  "Apps und Spiele suchen",
  "Installierte verwalten",
  "Empfohlen",
  "Von Freunden",
  "Werkzeuge",
  "Spiele",
  "Grid Defense",
])
  assert(market.includes(word), word);
cache["chess.js"] = require("chess.js");
react.useMemo = (fn) => fn();
function simulateChess() {
  const oldState = react.useState,
    oldRef = react.useRef;
  const state = [],
    refs = [];
  const { Board } = load("./ChessBoard");
  function renderBoard(options) {
    let i = 0;
    react.useState = (init) => {
      const k = i++;
      if (!(k in state)) state[k] = k === 1 ? true : init;
      return [state[k], (value) => (state[k] = value)];
    };
    let n = 0;
    react.useRef = (value) => (refs[n++] ??= { current: value });
    const ui = Board({ uid: "test", options, current: () => true });
    const buttons = [];
    function collect(item) {
      if (Array.isArray(item)) item.forEach(collect);
      else if (item?.children) {
        if (item.type === "Pressable") buttons.push(item);
        collect(item.children);
      }
    }
    collect(ui);
    return { buttons, xml: JSON.stringify(ui) };
  }
  function click(name) {
    const target = renderBoard().buttons.find(
      (b) =>
        b.props.accessibilityLabel?.startsWith(name + " ") ||
        b.props.accessibilityLabel === name ||
        b.children[0]?.children?.[0] === name,
    );
    assert(target && !target.props.disabled, name);
    target.props.onPress();
  }
  const store = cache["expo-secure-store"];
  store.setItemAsync = async () => {};
  try {
    assert.equal(renderBoard().buttons.filter((b) => b.props.accessibilityLabel).length, 64);
    click("e2");
    assert(renderBoard().xml.includes("e4 Zielfeld"));
    click("e4");
    assert(renderBoard().xml.includes("Schwarz am Zug"));
    click("Startstellung");
    assert(renderBoard().xml.includes("Stellung nach 0"));
    click("Aktuelle Stellung");
    click("Zurück");
    assert(renderBoard().xml.includes("Weiß am Zug"));
    click("Gegen Mira (lokaler Bot)");
    click("Schwarz");
    assert(renderBoard().xml.includes("Mira überlegt"));
    click("Pause");
    assert(renderBoard().xml.includes("Partie pausiert"));
    assert(
      renderBoard({
        ready: true,
        value: { showHints: false, reduceMenuMotion: true },
      }).xml.includes("Menübewegungen reduzieren"),
    );
    click("Weiterspielen");
    click("Matt in einem Zug");
    click("f7");
    click("g7");
    assert(renderBoard().xml.includes("Schachmatt!"));
    click("Zur Partie");
    assert(renderBoard().xml.includes("Mira überlegt"));
    console.log("Chess JSX: board, targets, e4, review, undo, mode, pause and mate passed");
  } finally {
    react.useState = oldState;
    react.useRef = oldRef;
  }
}
simulateChess();
const shelf = load("./GameShelf").GameShelf;
const { games } = load("./games");
assert.equal(games.length, 4);
{
  const { NativeGameSettings, GameControls } = load("./NativeGameSettings");
  const saved = react.useState,
    theme = appearance;
  try {
    for (const light of [true, false])
      for (const width of [320, 390, 768]) {
        appearance = { ...theme, light };
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        let selected = null,
          closed = 0,
          live = true;
        const current = () => live;
        const screen = () => {
          let i = 0;
          react.useState = (init) => (i++ === 0 ? [selected, (v) => (selected = v)] : saved(init));
          return NativeGameSettings({ uid: "u", current, close: () => closed++ });
        };
        const button = (tree, label) =>
          metricNodes(tree, (n) => n.props?.accessibilityLabel === label)[0];
        for (const game of games) {
          const menu = screen();
          button(menu, game.title + " öffnen").props.onPress();
          assert.equal(selected.game, game.game);
          const detail = screen();
          assert(button(detail, "Steuerungshinweise").props.disabled);
          assert(button(detail, "Menübewegungen reduzieren").props.disabled);
          detail.props.onRequestClose();
          assert.equal(selected, null);
        }
        screen().props.onRequestClose();
        assert.equal(closed, 1);
        const changes = [];
        const controls = GameControls({
          current,
          options: {
            ready: true,
            value: { showHints: true, reduceMenuMotion: false },
            toggle: (key) => changes.push(key),
          },
        });
        button(controls, "Steuerungshinweise").props.onPress();
        button(controls, "Menübewegungen reduzieren").props.onPress();
        live = false;
        button(controls, "Steuerungshinweise").props.onPress();
        assert.deepEqual(changes, ["showHints", "reduceMenuMotion"]);
      }
  } finally {
    react.useState = saved;
    appearance = theme;
  }
  console.log(
    "Game settings: four details, back navigation, disabled loading and stale owner, 320/390/768 both themes passed",
  );
}
for (const g of games) assert(load("./MarketArt").GameCover({ id: g.game }));
for (const width of [320, 390, 768]) {
  cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
  const gameUI = JSON.stringify(shelf({ uid: "u" }));
  for (const label of ["Jede Steuerung", "Favoriten", "Zuletzt", ...games.map((g) => g.title)])
    assert(gameUI.includes(label), label);
}
const savedState = react.useState;
for (const [query, expected] of [
  ["Mira", "Schon in Alo"],
  ["Grid Defense", "Noch nicht installierte Apps"],
  ["xyz123", "Keine Alo-App passt"],
]) {
  let n = 0;
  react.useState = (initial) => [++n === 5 ? query : initial, () => {}];
  const results = JSON.stringify(load("./Marketplace").Marketplace({ uid: "u" }));
  assert(results.includes(expected), expected);
}
react.useState = savedState;
console.log("Native games shelf, four covers and search sections passed");
const { NexusInbox } = load("./NexusInbox");
const { Account, ProfileBanner, ProfileLookEditor, ProfileWays, NativeSettingsHeader } =
  load("./Preferences");
cache["react-native"].Image = "Image";
const { MorePages, morePages } = load("./MorePages");
const { dockIcons } = load("./Library");
const webSections = "../src/lib/alo-app-sections.ts";
if (fs.existsSync(webSections)) {
  const { aloAppTurn } = load("../src/lib/alo-app-sections");
  const { nativeAppTurn, NATIVE_APP_WEB_IDS } = load("./app-icon-colors");
  for (const [id, web] of Object.entries(NATIVE_APP_WEB_IDS)) {
    assert(dockIcons[id], id);
    assert.equal(nativeAppTurn(id), aloAppTurn(web), id);
  }
}
for (const light of [false, true])
  for (const width of [320, 390]) {
    appearance = { light, haptic: true, sound: true };
    cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    const ui = JSON.stringify(
      Account({ uid: "u", profile: { display_name: "Test", xp: 380 }, control: appearance }),
    );
    for (const category of load("./profile-settings").PROFILE_SETTINGS_CATEGORIES)
      assert(ui.includes(category.title), category.title);
    let opened = [];
    const ways = ProfileWays({ width, light, enabled: true, openWay: (id) => opened.push(id) });
    for (const name of ["Trophäen", "Verlauf", "Freunde"]) {
      const button = findSpotlightButton(ways, name + " öffnen");
      assert(button && !button.props.disabled);
      button.props.onPress();
    }
    assert.deepEqual(opened, ["trophies", "history", "friends"]);
    const character = findSpotlightButton(ways, "Charakter öffnen");
    assert(character && !character.props.disabled);
    character.props.onPress();
    assert.equal(opened.at(-1), "life");
    let accountActive = true;
    const routes = [];
    const accountProfile = Account({
      uid: "u",
      account: { owner: "u", epoch: 5, current: () => accountActive },
      profile: { display_name: "Test", xp: 380 },
      control: appearance,
      go: (...args) => routes.push(args),
    });
    const directCharacter = findSpotlightButton(accountProfile, "Charakter öffnen");
    assert(directCharacter && !directCharacter.props.disabled);
    directCharacter.props.onPress();
    assert.deepEqual(routes, [["Werkzeuge", "life"]]);
    accountActive = false;
    directCharacter.props.onPress();
    assert.equal(routes.length, 1);

    const previousState = react.useState;
    const appearanceProfile = {
      uid: "u",
      account: { owner: "u", epoch: 6, current: () => true },
      profile: { display_name: "Test", xp: 380 },
      control: appearance,
    };
    const statusText = "Banner · im Konto gespeichert";
    function visibleText(tree, message) {
      return metricNodes(
        tree,
        (n) =>
          n.type === "Text" &&
          [n.children?.length ? n.children : n.props?.children].flat(Infinity).includes(message),
      ).length;
    }
    try {
      react.useState = (v) => [
        v && typeof v === "object" && v.status === "loading" && v.look
          ? { ...v, status: "ready" }
          : v,
        () => {},
      ];
      const collapsed = Account(appearanceProfile);
      assert.equal(visibleText(collapsed, statusText), 0);
      assert.equal(
        findSpotlightButton(collapsed, "Profil gestalten").props.accessibilityHint,
        statusText,
      );
      const old = react.useState;
      react.useState = (v) => (v === false ? [true, () => {}] : old(v));
      const expanded = Account(appearanceProfile);
      assert.equal(visibleText(expanded, statusText), 1);
      react.useState = (v) => [
        v && typeof v === "object" && v.status === "loading" && v.look
          ? { ...v, status: "conflict" }
          : v,
        () => {},
      ];
      assert.equal(
        visibleText(
          Account(appearanceProfile),
          "Auf einem anderen Gerät geändert. Bitte Kontostand erneut laden.",
        ),
        1,
      );
    } finally {
      react.useState = previousState;
    }
    const header = NativeSettingsHeader({
      title: "Einstellungen",
      detail: false,
      home: () => opened.push("home"),
      mira: () => opened.push("mira"),
    });
    findSpotlightButton(header, "Startseite").props.onPress();
    findSpotlightButton(header, "Mira öffnen").props.onPress();
    assert.deepEqual(opened.slice(-2), ["home", "mira"]);
    const detailHeader = NativeSettingsHeader({
      title: "Verlauf",
      detail: true,
      back: () => opened.push("back"),
    });
    findSpotlightButton(detailHeader, "Zurück zu Einstellungen").props.onPress();
    assert.equal(opened.at(-1), "back");
    const { ProfileTrophyGrid } = load("./NativeProfileSocial");
    const gallery = ProfileTrophyGrid({
      rows: [
        { id: "earned", title: "Test-Erfolg", icon: "🏅", category: "reps", unlocked: true },
        { id: "hidden", title: "Verborgener Erfolg", icon: null, category: null, unlocked: false },
        {
          id: "odd",
          title: "Unbekanntes Symbol",
          icon: "constructor",
          category: "constructor",
          unlocked: true,
        },
      ],
    });
    const cards = metricNodes(
      gallery,
      (node) =>
        node.props?.accessible === true && typeof node.props?.accessibilityLabel === "string",
    );
    assert.equal(cards.length, 3);
    assert.deepEqual(
      cards.map((card) => card.props.accessibilityLabel),
      [
        "Test-Erfolg, Freigeschaltet",
        "Verborgener Erfolg, Noch offen",
        "Unbekanntes Symbol, Freigeschaltet",
      ],
    );
    const ownLook = {
      banner: "own",
      frame: true,
      place: 17,
      picture: "data:image/jpeg;base64,/9j/2Q==",
    };
    const bannerTree = ProfileBanner({ look: ownLook, height: 96, edit: false, onToggle() {} });
    const cameraSurface = metricNodes(
      bannerTree,
      (n) =>
        n.props?.style?.width === 44 &&
        n.props?.style?.height === 44 &&
        n.props?.style?.borderRadius === 14,
    );
    assert.equal(cameraSurface.length, 1, "Camera surface uses the Web-like rounded rectangle");
    const banner = JSON.stringify(bannerTree);
    assert(banner.includes("Eigenes Kontobanner") && banner.includes(ownLook.picture));
    const actions = [];
    const tree = ProfileLookEditor({
      look: ownLook,
      ready: true,
      onSave(value) {
        actions.push(value);
      },
    });
    const editor = JSON.stringify(tree);
    const paletteButton = findSpotlightButton(tree, "Banner 3 · Lagune");
    assert(paletteButton);
    paletteButton.props.onPress();
    assert.deepEqual(actions, [{ banner: 2 }]);
    for (const label of [
      "Deine Farbe",
      "Dämmerung",
      "Lagune",
      "Morgenrot",
      "Nordlicht",
      "Kupfer",
      "Eigenes Bild",
      "17",
      "Profilrahmen",
      "Web-App",
    ])
      assert(editor.includes(label), label);
    let section = null;
    const settingsScope = createSpotlightAccountScope();
    settingsScope.update("u");
    const settingsAccount = settingsScope.capture("u");
    const changes = [];
    const settings = () =>
      Account({
        uid: "u",
        account: settingsAccount,
        profile: { display_name: "Test", xp: 380, share_activity: false },
        control: { ...appearance, ready: true, save: (patch) => changes.push(patch) },
        section,
        openSection: (id) => (section = id),
      });
    const overview = settings();
    const guardedHero = metricNodes(
      overview,
      (node) => node.props?.style?.maxWidth === 736 && node.props.style.width === "100%",
    );
    assert.equal(guardedHero.length, 1);
    const clusteredIdentity = metricNodes(
      guardedHero[0],
      (node) => node.props?.style?.marginTop === -62 && node.props.style.gap === 2,
    );
    assert.equal(clusteredIdentity.length, 1);
    assert(
      metricNodes(clusteredIdentity[0], (node) => node.props?.accessibilityLiveRegion === "polite")
        .length,
    );
    const identity = findSpotlightButton(clusteredIdentity[0], "Test");
    assert(identity && identity.props.accessibilityHint === "Eigenes Profil öffnen");
    const searchFields = metricNodes(
      overview,
      (node) => node.props?.accessibilityLabel === "In Einstellungen suchen",
    );
    assert.equal(searchFields.length, 1);
    assert.equal(searchFields[0].props.placeholder, "In Einstellungen suchen");
    assert.equal(
      searchFields[0].props.accessibilityHint,
      "Suche nach Einstellung, App oder Kurzbeschreibung.",
    );
    for (const [query, label, page] of [
      ["Gemini API", "Mira-Einstellungen öffnen", "Mira-Einstellungen"],
      ["Smartwatch", "Alo Health-Einstellungen öffnen", "Health-Einstellungen"],
      ["Weckton", "Wecker-Einstellungen öffnen", "Wecker"],
      ["Grafik Steuerung", "Spiele öffnen", "Spieleinstellungen"],
    ]) {
      const visits = [];
      const filtered = Account({
        uid: "u",
        account: settingsAccount,
        profile: { display_name: "Test", xp: 380 },
        control: { ...appearance, ready: true },
        query,
        go: (p) => visits.push(p),
      });
      const hit = metricNodes(filtered, (node) => node.props?.accessibilityLabel === label);
      assert.equal(hit.length, 1, query);
      assert.equal(hit[0].props.disabled, page === null);
      hit[0].props.onPress();
      assert.deepEqual(visits, page ? [page] : []);
    }

    for (const category of load("./profile-settings").PROFILE_SETTINGS_CATEGORIES) {
      const target = metricNodes(
        overview,
        (node) => node.props?.accessibilityLabel === category.title + " öffnen",
      );
      assert.equal(target.length, 1);
      target[0].props.onPress();
      assert.equal(section, category.id);
      const screen = settings();
      assert(!JSON.stringify(screen).includes("In Einstellungen suchen"));
      if (section === "controls") {
        const switches = metricNodes(screen, (node) => node.props?.accessibilityRole === "switch");
        assert.equal(switches.length, 2);
        switches.forEach((node) => node.props.onPress());
        assert.deepEqual(changes, [{ sound: false }, { haptic: false }]);
      }
      if (section === "profile") {
        const name = metricNodes(
          screen,
          (node) => node.props?.accessibilityLabel === "Anzeigename",
        )[0];
        assert.equal(name.props.value, "Test");
        assert.equal(name.props.editable, true);
      }
    }
    section = "profile";
    settingsScope.update("v");
    settingsScope.update("u");
    const staleName = metricNodes(
      settings(),
      (node) => node.props?.accessibilityLabel === "Anzeigename",
    )[0];
    assert.equal(staleName.props.value, "Test");
    assert.equal(staleName.props.editable, false);
    const nexusTree = NexusInbox({ uid: "u", items: [] });
    const lists = metricNodes(nexusTree, (node) => node.type === "ScrollView");
    assert.equal(lists.length, 1);
    assert(!JSON.stringify(lists[0]).includes("Chats durchsuchen"));
    assert(JSON.stringify(nexusTree).includes("Chats durchsuchen"));
    const nexusSearch = findSpotlightButton(nexusTree, "Nexus Chats durchsuchen");
    assert.equal(typeof nexusSearch.props.onFocus, "function");
    assert.equal(typeof nexusSearch.props.onBlur, "function");
    assert(findSpotlightButton(nexusTree, "Neuen Chat starten"));
    const inbox = JSON.stringify(
      NexusInbox({
        uid: "u",
        items: [
          { kind: "room", room_id: "demo", other_name: "Alo Freunde", preview: "Hallo!" },
          { kind: "dm", conversation_id: "test", other_name: "Leo" },
        ],
      }),
    );
    const knownNexus = NexusInbox({
      uid: "u",
      items: [
        {
          kind: "room",
          room_id: "demo",
          other_name: "Alo Freunde",
          unread: 1,
          preview: "Hallo!",
          last_message_at: "2027-01-01T10:00:00Z",
        },
      ],
      state: "",
    });
    const knownNexusText = JSON.stringify(knownNexus);
    assert(knownNexusText.includes("1 ungelesen"));
    {
      const storage = load("./MarketBlocks"),
        rn = cache["react-native"];
      const prior = [storage.useLocal, rn.Alert, react.useEffect];
      const saved = new Map(),
        cleanup = [],
        events = { current: null };
      let live = true,
        actions = [];
      try {
        storage.useLocal = (k, initial) => [saved.get(k) ?? initial, (v) => saved.set(k, v), true];
        rn.Alert = {
          alert: (_name, _message, options) => {
            actions = options;
          },
        };
        react.useEffect = (fn) => {
          const dispose = fn();
          if (dispose) cleanup.push(dispose);
        };
        const room = () =>
          NexusInbox({
            uid: "alice",
            items: [{ kind: "room", room_id: "demo", other_name: "Alo Freunde", unread: 2 }],
            state: "",
            inboxEvent: events,
            current: () => live,
          });
        const hold = (tree) =>
          metricNodes(
            tree,
            (node) =>
              typeof node.props?.onLongPress === "function" &&
              JSON.stringify(node).includes("Alo Freunde"),
          )[0].props.onLongPress();
        hold(room());
        const mute = actions.find((a) => a.text === "Stummschalten");
        live = false;
        mute.onPress();
        assert.equal(saved.size, 0);
        live = true;
        hold(room());
        actions.find((a) => a.text === "Stummschalten").onPress();
        assert.deepEqual(saved.get("nexus.muted.alice"), ["demo"]);
        const mutedRoom = room();
        assert(JSON.stringify(mutedRoom).includes("Stumm"));
        assert(JSON.stringify(mutedRoom).includes("2 ungelesene Nachrichten"));
        hold(mutedRoom);
        actions.find((a) => a.text === "Ton einschalten").onPress();
        assert.deepEqual(saved.get("nexus.muted.alice"), []);
      } finally {
        cleanup.forEach((fn) => fn());
        [storage.useLocal, rn.Alert, react.useEffect] = prior;
      }
      assert.equal(events.current, null);
    }
    assert(knownNexusText.includes("Noch keine Direktnachrichten."));
    assert(findSpotlightButton(knownNexus, "Gespräch starten"));
    const unknownNexus = JSON.stringify(
      NexusInbox({
        uid: "u",
        items: [{ kind: "room", room_id: "demo", other_name: "Alo Freunde" }],
        state: "",
      }),
    );
    assert(!unknownNexus.includes("1 ungelesen"));
    assert(unknownNexus.includes("Ungelesen-Status nicht verfügbar"));
    for (const [unread, expected] of [
      [0, null],
      [2, "2 ungelesene Nachrichten"],
      [100, "Mehr als 99 ungelesene Nachrichten"],
    ]) {
      const snapshot = JSON.stringify(
        NexusInbox({
          uid: "u",
          items: [{ kind: "room", room_id: "demo", other_name: "Alo Freunde", unread }],
          state: "",
        }),
      );
      assert(!snapshot.includes("Ungelesen-Status nicht verfügbar"));
      if (expected) assert(snapshot.includes(expected));
      else assert(!snapshot.includes("0 ungelesene"));
    }
    const loadingNexus = JSON.stringify(NexusInbox({ uid: "u", items: [], state: "" }));
    assert(!loadingNexus.includes("Noch keine Direktnachrichten."));
    const errorNexus = JSON.stringify(
      NexusInbox({ uid: "u", items: [], state: "Laden fehlgeschlagen" }),
    );
    assert(!errorNexus.includes("Noch keine Direktnachrichten."));
    for (const label of [
      "Chats",
      "Nexus · Cloud-Chats",
      "Favoriten",
      "Mira",
      "Räume",
      "Hallo!",
      "Direktnachrichten",
      "Leo",
    ])
      assert(inbox.includes(label), label);
    assert.equal(morePages.length, 8);
    for (const page of morePages) {
      assert(dockIcons[page]);
      assert(MorePages({ uid: "u", page }));
    }
  }
console.log(
  "Native settings, 23 library destinations, eight additional screens and Nexus at 320/390 in both modes passed",
);

async function verifyMiraAnswerCopy() {
  const { NativeMiraAnswerActions } = load("./NativeMiraAnswerActions");
  const prior = cache["react-native"].NativeModules;
  const payloads = [];
  cache["react-native"].NativeModules = {
    AloTextPicker: { copyMiraAnswer: async (value) => (payloads.push(value), true) },
  };
  try {
    const scope = createSpotlightAccountScope();
    scope.update("copy-probe");
    const account = scope.capture("copy-probe");
    const owner = "copy-probe";
    const text = "Private Testantwort\n" + "Länger als hundertzwanzig Zeichen. ".repeat(6);
    const message = { role: "assistant", content: text };
    for (const light of [false, true]) {
      appearance = { light, haptic: true, sound: true };
      for (const width of [320, 390]) {
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        const ui = NativeMiraAnswerActions({ message, account, owner });
        const copy = findSpotlightButton(ui, "Antwort kopieren");
        assert(copy && !copy.props.disabled);
        assert.equal(copy.props.style({ pressed: false }).minHeight, 44);
        await copy.props.onPress();
        assert.equal(payloads.at(-1), text);
      }
    }
    assert.equal(payloads.length, 4);
    for (const invalid of ["x".repeat(32001), "a\0b"]) {
      const ui = NativeMiraAnswerActions({
        message: { role: "assistant", content: invalid },
        account,
        owner,
      });
      const copy = findSpotlightButton(ui, "Antwort kopieren");
      assert(copy.props.disabled);
      await copy.props.onPress();
    }
    assert.equal(
      NativeMiraAnswerActions({ message: { role: "user", content: text }, account, owner }),
      null,
    );
    assert.equal(NativeMiraAnswerActions({ message, account, owner: "other" }), null);
    const stale = findSpotlightButton(
      NativeMiraAnswerActions({ message, account, owner }),
      "Antwort kopieren",
    );
    scope.update("other");
    scope.update(owner);
    await stale.props.onPress();
    assert.equal(payloads.length, 4);
    assert.equal(NativeMiraAnswerActions({ message, account, owner }), null);
    // Model one persistent component instance, with two different replies at
    // the same chat position and a delayed native acknowledgment.
    const currentScope = createSpotlightAccountScope();
    currentScope.update(owner);
    const freshAccount = currentScope.capture(owner);
    const previousHooks = [react.useState, react.useRef, react.useEffect];
    let refs = [],
      cursor = 0,
      cleanup,
      receipts = [],
      complete;
    try {
      react.useState = () => [null, (next) => receipts.push(next)];
      react.useRef = (initial) => ((refs[cursor] ??= { current: initial }), refs[cursor++]);
      react.useEffect = (effect) => {
        if (!cleanup) cleanup = effect();
      };
      cache["react-native"].NativeModules.AloTextPicker.copyMiraAnswer = (value) => {
        payloads.push(value);
        return new Promise((resolve) => {
          complete = resolve;
        });
      };
      const renderReply = (reply) => {
        cursor = 0;
        return findSpotlightButton(
          NativeMiraAnswerActions({ message: reply, account: freshAccount, owner }),
          "Antwort kopieren",
        );
      };
      const old = renderReply(message);
      const pending = old.props.onPress();
      const replacement = { role: "assistant", content: "Neue Testantwort" };
      const next = renderReply(replacement);
      await old.props.onPress();
      assert.equal(payloads.length, 5);
      complete(true);
      await pending;
      assert.deepEqual(receipts, []);
      const second = next.props.onPress();
      assert.equal(payloads.at(-1), replacement.content);
      currentScope.update("another-owner");
      currentScope.update(owner);
      complete(true);
      await second;
      assert.deepEqual(receipts, []);
      await next.props.onPress();
      assert.equal(payloads.length, 6);
      cleanup();
      await old.props.onPress();
      assert.equal(payloads.length, 6);
    } finally {
      [react.useState, react.useRef, react.useEffect] = previousHooks;
    }
    console.log(
      "Native Mira actual copy callback: exact text, stale reply/receipt, 320/390 dark/light passed",
    );
  } finally {
    cache["react-native"].NativeModules = prior;
  }
}
async function verifyMiraAnswerReader() {
  const {
    createMiraSpeechCoordinator,
    miraReadChunks,
    MAX_MIRA_READ_LENGTH,
    MIRA_SPEECH_START_TIMEOUT_MS,
  } = load("./mira-answer-reader");
  const { NativeMiraAnswerActions } = load("./NativeMiraAnswerActions");
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const reply = (content) => ({ role: "assistant", content });
  const large = "a".repeat(2999) + "😀" + "b".repeat(3001) + " Ende";
  const chunks = miraReadChunks(large);
  assert.equal(chunks.join(""), large);
  assert(chunks.every((chunk) => chunk.length <= 3000));
  assert(
    chunks.every((chunk) => !(/[\uD800-\uDBFF]$/.test(chunk) || /^[\uDC00-\uDFFF]/.test(chunk))),
  );
  assert(miraReadChunks("abcd😀ef", 4).every((chunk) => chunk.length <= 4));
  for (const invalid of ["", "  ", "x".repeat(MAX_MIRA_READ_LENGTH + 1), "a\0b", null])
    assert.equal(miraReadChunks(invalid), null);

  function fixture(voices = () => Promise.resolve([{ identifier: "local" }])) {
    let nextTimer = 1,
      now = 0,
      voiceRequests = 0;
    const timers = new Map();
    const clock = {
      setTimeout(fn, delay) {
        const id = nextTimer++;
        timers.set(id, { fn, at: now + delay });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
      advance(ms) {
        const until = now + ms;
        while (true) {
          const entry = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
          if (!entry || entry[1].at > until) break;
          timers.delete(entry[0]);
          now = entry[1].at;
          entry[1].fn();
        }
        now = until;
      },
    };
    const calls = [],
      stops = [],
      reports = [];
    let stopMode = "ok";
    const speech = {
      maxSpeechInputLength: 3000,
      getAvailableVoicesAsync() {
        voiceRequests++;
        return voices();
      },
      speak(text, options) {
        calls.push({ text, options });
      },
      stop() {
        stops.push(stopMode);
        if (stopMode === "fail") return Promise.reject(Error("native stop"));
        if (stopMode === "delay") {
          return new Promise((resolve) => {
            speech.resolveStop = resolve;
          });
        }
        return Promise.resolve();
      },
    };
    const coordinator = createMiraSpeechCoordinator(speech, clock);
    const scope = createSpotlightAccountScope();
    function owner(id, capture = scope.capture(id)) {
      const o = coordinator.createOwner({
        current: capture.current,
        report: (state) => reports.push(state),
      });
      o.mount();
      return o;
    }
    scope.update("A");
    const a = owner("A");
    return {
      calls,
      stops,
      reports,
      a,
      speech,
      scope,
      owner,
      clock,
      timers,
      voiceRequests: () => voiceRequests,
      mode: (value) => (stopMode = value),
    };
  }

  // Entire long answer is read, and only the native onStart marks playback active.
  {
    const f = fixture();
    const m = reply(large);
    f.a.start(m, () => true);
    assert.equal(f.reports.at(-1).phase, "starting");
    await flush();
    assert.equal(f.calls.length, 1);
    assert.equal(f.reports.at(-1).phase, "starting");
    f.calls[0].options.onStart();
    assert.equal(f.reports.at(-1).phase, "speaking");
    for (let i = 0; i < chunks.length; i++) {
      assert.equal(f.calls[i].text, chunks[i]);
      f.calls[i].options.onStart();
      f.calls[i].options.onDone();
      await flush();
    }
    assert.equal(f.calls.map(({ text }) => text).join(""), large);
    assert.equal(f.reports.at(-1).phase, "done");
    assert.equal(f.stops.length, 0);
  }

  // Replacing a message waits for native stop, and stale onDone cannot revive it.
  {
    const f = fixture();
    f.a.start(reply(large), () => true);
    await flush();
    const old = f.calls[0];
    f.mode("delay");
    const next = reply("zweite Antwort");
    f.a.start(next, () => true);
    await flush();
    assert.equal(f.calls.length, 1);
    assert.equal(f.stops.length, 1);
    old.options.onDone();
    f.speech.resolveStop();
    await flush();
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[1].text, next.content);
    old.options.onDone();
    await flush();
    assert.equal(f.calls.length, 2);
  }

  // A route change during a delayed native stop cannot launch deferred playback.
  {
    const f = fixture();
    f.a.start(reply("alt"), () => true);
    await flush();
    f.mode("delay");
    let allowed = true;
    f.a.start(reply("nicht mehr sichtbar"), () => allowed);
    await flush();
    allowed = false;
    f.a.stop();
    f.speech.resolveStop();
    // Two stop requests can refer to the same token; the second is a no-op.
    await flush();
    assert.equal(f.calls.length, 1);
  }

  // A stale native start after a route invalidation stops only its own token.
  {
    const f = fixture();
    let allowed = true;
    f.a.start(reply("unterwegs"), () => allowed);
    await flush();
    allowed = false;
    f.calls[0].options.onStart();
    await flush();
    assert.equal(f.stops.length, 1);
    assert.equal(f.reports.at(-1), null);
  }

  // Account epoch A→B→A and stale cleanup never stop the replacement owner's speech.
  {
    const f = fixture();
    f.a.start(reply("alter Account"), () => true);
    await flush();
    const old = f.calls[0];
    f.scope.update("B");
    f.scope.update("A");
    const next = f.owner("A");
    next.start(reply("neues Konto"), () => true);
    await flush();
    assert.equal(f.calls.length, 2);
    const stopCount = f.stops.length;
    f.a.dispose();
    old.options.onDone();
    f.a.start(reply("stale"), () => true);
    await flush();
    assert.equal(f.stops.length, stopCount);
    assert.equal(f.calls.length, 2);
  }

  // Reader yields to a real exclusive Live lease; stale release/reader stop can't stop Live.
  {
    const f = fixture();
    f.a.start(reply("Antwort"), () => true);
    await flush();
    f.mode("delay");
    const live = f.a.claim("live");
    assert(live.current());
    let resolved = false;
    void live.ready.then(() => (resolved = true));
    await flush();
    assert.equal(resolved, false);
    f.a.start(reply("unterbrochen"), () => true);
    f.speech.resolveStop();
    assert.equal(await live.ready, true);
    f.mode("ok");
    let completed = 0;
    await live.speak("Live", { onDone: () => completed++ });
    assert.equal(f.calls.length, 2);
    const before = f.stops.length;
    await f.a.stop();
    assert.equal(f.stops.length, before);
    f.a.start(reply("nichts"), () => true);
    await flush();
    assert.equal(f.calls.length, 2);
    const old = f.calls[1];
    await live.release();
    old.options.onDone();
    assert.equal(completed, 0);
    const dictation = f.a.claim("dictation");
    assert.equal(await dictation.ready, true);
    f.a.start(reply("während Diktat"), () => true);
    await flush();
    assert.equal(f.calls.length, 2);
    await dictation.release();
    f.a.start(reply("nach Diktat"), () => true);
    await flush();
    assert.equal(f.calls.length, 3);
    const later = f.stops.length;
    await live.stop();
    await live.release();
    assert.equal(f.stops.length, later);
    assert.equal(f.calls[2].text, "nach Diktat");
  }

  // Stop failure is truthful and blocks overlapping speech; manual retry stops it.
  {
    const f = fixture();
    const m = reply("Stopptest");
    f.a.start(m, () => true);
    await flush();
    f.calls[0].options.onStart();
    f.mode("fail");
    await f.a.start(m, () => true);
    assert.equal(f.reports.at(-1).phase, "stop-error");
    const live = f.a.claim("live");
    assert.equal(await live.ready, false);
    assert.equal(f.calls.length, 1);
    f.mode("ok");
    await f.a.start(m, () => true);
    assert.equal(f.reports.at(-1).phase, "stopped");
    f.a.start(reply("Neu"), () => true);
    await flush();
    assert.equal(f.calls.length, 2);
    f.calls[1].options.onError();
    assert.equal(f.reports.at(-1).phase, "error");
  }

  // User stop is confirmed only after the actual native stop completes, even
  // when onStopped fires while stop() is pending. A new turn clears the receipt.
  {
    const f = fixture();
    const m = reply("Stopp");
    f.a.start(m, () => true);
    await flush();
    f.calls[0].options.onStart();
    f.mode("delay");
    const stop = f.a.start(m, () => true);
    assert.equal(f.reports.at(-1).phase, "stopping");
    await flush();
    f.calls[0].options.onStopped();
    assert.equal(f.reports.at(-1).phase, "stopping");
    f.speech.resolveStop();
    await stop;
    assert.equal(f.reports.at(-1).phase, "stopped");
    f.a.start(m, () => true);
    await flush();
    f.mode("delay");
    const stale = f.a.start(m, () => true);
    await flush();
    f.a.stop();
    f.speech.resolveStop();
    await stale;
    await flush();
    assert.equal(f.reports.at(-1), null);
    // Exclusive Live takeover also invalidates a pending stop receipt.
    f.mode("ok");
    f.a.start(m, () => true);
    await flush();
    f.mode("delay");
    const interrupted = f.a.start(m, () => true);
    await flush();
    const live = f.a.claim("live");
    assert.equal(f.reports.at(-1), null);
    f.speech.resolveStop();
    await interrupted;
    assert.equal(await live.ready, true);
    assert.equal(f.reports.at(-1), null);
    await live.release();
  }

  // No voice engine response: don't submit any text to Expo's delayed queue.
  // Timeout is honest, cancel is immediate and a later engine init may only
  // service the NEW current account/turn, never old private text.
  {
    let resolveVoices;
    const f = fixture(() => new Promise((resolve) => (resolveVoices = resolve)));
    const m = reply("private old");
    f.a.start(m, () => true);
    await flush();
    assert.equal(f.voiceRequests(), 1);
    assert.equal(f.calls.length, 0);
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS - 1);
    assert.equal(f.reports.at(-1).phase, "starting");
    f.clock.advance(1);
    assert.equal(f.reports.at(-1).phase, "error");
    assert.equal(f.calls.length, 0);
    const cancel = reply("cancel during prepare");
    f.a.start(cancel, () => true);
    await flush();
    await f.a.start(cancel, () => true);
    assert.equal(f.reports.at(-1).phase, "stopped");
    assert.equal(f.stops.length, 0);
    assert.equal(f.timers.size, 0);
    f.scope.update("B");
    f.scope.update("A");
    const fresh = f.owner("A");
    fresh.start(reply("fresh"), () => true);
    await flush();
    assert.equal(f.voiceRequests(), 1);
    resolveVoices([{ identifier: "local" }]);
    await flush();
    assert.deepEqual(
      f.calls.map(({ text }) => text),
      ["fresh"],
    );
    f.calls[0].options.onStart();
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS * 10);
    assert.equal(f.reports.at(-1).phase, "speaking");
    await fresh.stop();
  }

  // A ready engine which never sends onStart/onError also fails boundedly.
  // Late native events don't revive speech, and timeout can't affect a new lease.
  {
    const f = fixture();
    const m = reply("no start callback");
    f.a.start(m, () => true);
    await flush();
    const old = f.calls[0];
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS);
    assert.equal(f.reports.at(-1).phase, "error");
    await flush();
    assert.equal(f.stops.length, 1);
    old.options.onStart();
    old.options.onDone();
    assert.equal(f.reports.at(-1).phase, "error");
    const live = f.a.claim("live");
    assert.equal(await live.ready, true);
    let errors = 0;
    assert.equal(await live.speak("new Live", { onError: () => errors++ }), true);
    const current = f.calls[1];
    current.options.onStart();
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS * 10);
    assert.equal(errors, 0);
    assert.equal(f.stops.length, 1);
    await live.release();
    // A real native Live dispatch has its own deadline too.
    const next = f.a.claim("live");
    assert.equal(await next.ready, true);
    assert.equal(await next.speak("no native start", { onError: () => errors++ }), true);
    const late = f.calls[2];
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS);
    await flush();
    assert.equal(errors, 1);
    late.options.onStart();
    late.options.onError();
    assert.equal(errors, 1);
    await next.release();
  }

  // Live shares the readiness gate; release cancels pending voice without
  // sending its text, and a missing engine reports exactly one error.
  {
    let resolveVoices;
    const f = fixture(() => new Promise((resolve) => (resolveVoices = resolve)));
    const live = f.a.claim("live");
    assert.equal(await live.ready, true);
    let errors = 0;
    const pending = live.speak("private Live", { onError: () => errors++ });
    await flush();
    assert.equal(f.calls.length, 0);
    await live.release();
    assert.equal(await pending, false);
    assert.equal(errors, 0);
    const second = f.a.claim("live");
    assert.equal(await second.ready, true);
    const expired = second.speak("would be private", { onError: () => errors++ });
    await flush();
    f.clock.advance(MIRA_SPEECH_START_TIMEOUT_MS);
    assert.equal(await expired, false);
    assert.equal(errors, 1);
    await second.release();
    resolveVoices([{ identifier: "local" }]);
    await flush();
    assert.equal(f.calls.length, 0);
    assert.equal(f.timers.size, 0);
  }

  // Unsupported text and disposed owner never call the real native engine.
  {
    const f = fixture();
    f.a.start(reply("x".repeat(MAX_MIRA_READ_LENGTH + 1)), () => true);
    assert.equal(f.reports.at(-1).phase, "unsupported");
    await flush();
    f.a.dispose();
    f.a.start(reply("stale"), () => true);
    await flush();
    assert.equal(f.calls.length, 0);
  }

  const prior = cache["react-native"].NativeModules;
  cache["react-native"].NativeModules = { AloTextPicker: { copyMiraAnswer: async () => true } };
  try {
    const scope = createSpotlightAccountScope();
    scope.update("reader");
    const account = scope.capture("reader"),
      owner = account.owner;
    const message = reply("Tatsächliche Antwort");
    const calls = [];
    const reader = (value) => calls.push(value);
    for (const light of [false, true]) {
      appearance = { light, haptic: true, sound: true };
      for (const width of [320, 390]) {
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        const ui = NativeMiraAnswerActions({ message, account, owner, reader });
        const read = findSpotlightButton(ui, "Miras Antwort vorlesen");
        assert(read && !read.props.disabled);
        assert.equal(read.props.style({ pressed: false }).minHeight, 44);
        read.props.onPress();
        assert.equal(calls.at(-1), message);
        const active = NativeMiraAnswerActions({
          message,
          account,
          owner,
          reader,
          reading: { message, phase: "speaking" },
        });
        const stop = findSpotlightButton(active, "Miras Antwort stoppen");
        assert(stop && stop.props.accessibilityState.selected);
        stop.props.onPress();
        assert.equal(calls.at(-1), message);
        assert(JSON.stringify(active).includes("Mira liest vor"));
        for (const [phase, label] of [
          ["starting", "Vorlesen wird vorbereitet"],
          ["stopping", "Vorlesen wird gestoppt"],
          ["stopped", "Vorlesen gestoppt"],
          ["done", "Vorlesen beendet"],
          ["error", "Vorlesen nicht verfügbar"],
        ]) {
          const status = NativeMiraAnswerActions({
            message,
            account,
            owner,
            reader,
            reading: { message, phase },
          });
          assert(JSON.stringify(status).includes(label));
          assert.equal(JSON.stringify(status).includes("Mira liest vor"), false);
          if (phase === "stopping")
            assert(findSpotlightButton(status, "Miras Antwort stoppen").props.disabled);
        }
        const disabled = NativeMiraAnswerActions({
          message,
          account,
          owner,
          reader,
          readDisabled: true,
        });
        assert(findSpotlightButton(disabled, "Miras Antwort vorlesen").props.disabled);
        const tooLong = NativeMiraAnswerActions({
          message: reply("x".repeat(MAX_MIRA_READ_LENGTH + 1)),
          account,
          owner,
          reader,
        });
        assert(findSpotlightButton(tooLong, "Miras Antwort vorlesen").props.disabled);
        assert(JSON.stringify(tooLong).includes("32.000 Zeichen"));
        const failed = NativeMiraAnswerActions({
          message,
          account,
          owner,
          reader,
          reading: { message, phase: "stop-error" },
        });
        assert(findSpotlightButton(failed, "Miras Antwort stoppen"));
        assert(JSON.stringify(failed).includes("Stoppen fehlgeschlagen"));
      }
    }
    const stale = findSpotlightButton(
      NativeMiraAnswerActions({ message, account, owner, reader }),
      "Miras Antwort vorlesen",
    );
    const count = calls.length;
    scope.update("other");
    scope.update(owner);
    stale.props.onPress();
    assert.equal(calls.length, count);
  } finally {
    cache["react-native"].NativeModules = prior;
  }

  const shell = fs.readFileSync("index.js", "utf8");
  const voice = fs.readFileSync("Composer.js", "utf8");
  assert.doesNotMatch(shell, /Speech\.(speak|stop)|reply\.slice\(0, 3500\)/);
  assert.doesNotMatch(voice, /Speech\.(speak|stop)/);
  assert.match(shell, /answerReader\.claim\("live"\)/);
  assert.match(shell, /answerReader\.claim\("dictation"\)/);
  assert.match(shell, /readAnswer\(completed\.at\(-1\), true, answerGeneration\)/);
  assert.match(voice, /void audio\.speak\(part,/);
  console.log(
    "Native Mira reader: exact full text, async native lifecycle, owner/route/Live/dictation guards and 320/390 dark/light JSX passed",
  );
}

// Real banner markup built from the same Berlin snapshot: no guessed events.
function verifyMiraSeasonHeader() {
  const { NativeMiraSeasonHeaderView, nativeMiraSeasonAccent } = load("./NativeMiraSeasonHeader");
  const { nativeSeasonSnapshot } = load("./native-season-clock");
  const scope = createSpotlightAccountScope();
  scope.update("season-header-probe");
  const account = scope.capture("season-header-probe");
  const pre = nativeSeasonSnapshot(Date.parse("2026-12-31T23:59:50+01:00"));
  const post = nativeSeasonSnapshot(Date.parse("2027-01-01T00:00:00+01:00"));
  const quiet = nativeSeasonSnapshot(Date.parse("2027-01-03T00:00:00+01:00"));
  const christmas = nativeSeasonSnapshot(Date.parse("2027-12-20T12:00:00+01:00"));
  assert.equal(nativeMiraSeasonAccent(pre, false).shortLabel, "00:10");
  assert.equal(nativeMiraSeasonAccent(post, false).shortLabel, "2027");
  assert.equal(nativeMiraSeasonAccent(post, false).newYear, true);
  assert.equal(nativeMiraSeasonAccent(quiet, false), null);
  assert.equal(nativeMiraSeasonAccent(christmas, false).palette, null);
  const label = nativeMiraSeasonAccent(post, false).accessibilityLabel;
  const root = fs.readFileSync("index.js", "utf8");
  assert.match(root, /<NativeMiraSeasonHeader/);
  assert.doesNotMatch(root, /<NativeSeasonBanner|Silvester-Hinweis schließen/);
  function luminance(hex) {
    return [1, 3, 5]
      .map((p) => parseInt(hex.slice(p, p + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  }
  for (const light of [false, true]) {
    appearance = { light, haptic: true, sound: true };
    const accent = nativeMiraSeasonAccent(post, light);
    const background = light ? 1 : 0,
      ink = luminance(accent.palette.ink);
    assert((Math.max(background, ink) + 0.05) / (Math.min(background, ink) + 0.05) >= 4.5);
    for (const width of [320, 390, 600]) {
      for (const fontScale of [1, 1.35]) {
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800, fontScale });
        let menus = 0,
          navigations = 0;
        const ui = NativeMiraSeasonHeaderView({
          snapshot: post,
          account,
          onMenu: () => menus++,
          onOpen: () => navigations++,
        });
        const serialized = JSON.stringify(ui);
        assert(!serialized.includes("mira-season-banner"));
        const displayedText = metricNodes(ui, (node) => node.type === "Text");
        assert(
          displayedText.every(
            (node) =>
              !JSON.stringify(node.props?.children ?? node.children ?? []).includes(
                "Frohes neues Jahr!",
              ),
          ),
        );
        assert(!serialized.includes("Hinweis schließen"));
        for (const color of accent.palette.stops) assert(serialized.includes(color), color);
        const box = metricNodes(ui, (node) => node.props?.testID === "mira-season-header")[0];
        assert.equal(box.props.style.height, 48);
        assert.equal(box.props.style.top, 15);
        assert(width - box.props.style.left - box.props.style.right >= 100);
        const menu = findSpotlightButton(ui, "Mira-Menü öffnen");
        const open = findSpotlightButton(ui, label);
        assert(menu && open);
        assert.equal(menu.props.style.minHeight, 44);
        assert.equal(open.props.style({ pressed: false }).minHeight, 44);
        assert.equal(open.props.style({ pressed: false }).minWidth, 44);
        menu.props.onPress();
        open.props.onPress();
        assert.equal(menus, 1);
        assert.equal(navigations, 1);
        const other = NativeMiraSeasonHeaderView({ snapshot: christmas, account });
        assert(
          findSpotlightButton(other, nativeMiraSeasonAccent(christmas, light).accessibilityLabel),
        );
        assert(!JSON.stringify(other).includes(accent.palette.stops[0]));
        const baseline = NativeMiraSeasonHeaderView({ snapshot: quiet, account });
        assert(findSpotlightButton(baseline, "Mira-Menü öffnen"));
        assert(!findSpotlightButton(baseline, label));
        assert(!JSON.stringify(baseline).includes(accent.palette.stops[0]));
      }
    }
  }
  const stale = NativeMiraSeasonHeaderView({
    snapshot: post,
    account,
    onOpen: () => assert.fail("stale event navigation"),
  });
  scope.update("other");
  scope.update("season-header-probe");
  findSpotlightButton(stale, label).props.onPress();
  const baseline = NativeMiraSeasonHeaderView({ snapshot: post, account });
  assert(!findSpotlightButton(baseline, label));
  console.log(
    "Native Mira seasonal header, no banner, 320/390 dark/light large font and owner guards passed",
  );
}
async function verifyMiraAnswerRatings() {
  const { useChats } = load("./Mira");
  const { NativeMiraAnswerActions } = load("./NativeMiraAnswerActions");
  const { nativeMiraProviderHistory } = load("./mira-local-turn");
  const { miraBody } = load("./mira-request");
  const vault = cache["expo-secure-store"];
  const saved = new Map(),
    writes = [];
  const previous = [
    react.useState,
    react.useRef,
    react.useEffect,
    vault.getItemAsync,
    vault.setItemAsync,
  ];
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  vault.getItemAsync = async (key) => saved.get(key);
  vault.setItemAsync = async (key, value) => (writes.push(key), saved.set(key, value));
  const scope = createSpotlightAccountScope();
  let active,
    account,
    generation = 0;
  async function mount(owner) {
    scope.update(owner);
    account = scope.capture(owner);
    const values = [],
      refs = [];
    let index = 0,
      first = true;
    react.useState = (init) => {
      const i = index++;
      if (first) values[i] = typeof init === "function" ? init() : init;
      return [values[i], (v) => (values[i] = v)];
    };
    react.useEffect = (fn) => {
      if (first) fn();
    };
    react.useRef = (value) => (refs[index++] ??= { current: value });
    const render = () => {
      index = 0;
      return useChats(owner);
    };
    render();
    first = false;
    await flush();
    active = render();
    return render;
  }
  function callback(message, history) {
    const captured = account,
      currentGeneration = generation,
      store = active;
    return (_, direction) =>
      store.rate({
        message,
        direction,
        account: captured,
        owner: captured.owner,
        epoch: captured.epoch,
        current: () => currentGeneration === generation,
        history,
      });
  }
  try {
    let render = await mount("rating-a");
    const q = { role: "user", content: "Frage" };
    const m = { role: "assistant", content: "Antwort" };
    const pair = [q, m];
    assert.equal(active.ready, true);
    assert.equal(active.canRate(m), false);
    active.record(pair);
    active = render();
    assert.equal(active.canRate(m), true);
    const old = callback(m, pair);
    assert.equal(old(m, "up"), true);
    assert.equal(active.ratings.get(m), "up");
    assert.equal(old(m, "up"), true);
    assert.equal(active.ratings.get(m), null);
    assert.equal(old(m, "down"), true);
    assert.equal(active.ratings.get(m), "down");
    assert.equal(pair[1], m);
    assert.equal(m.answerRating, undefined);
    await flush();
    assert.equal(JSON.parse(saved.get("alo.mira.rating-a"))[0].messages[1].answerRating, "down");
    // Open a different chat and then return to the same stored message object.
    const chatId = active.current;
    generation++;
    active.choose("temp");
    generation++;
    active.choose(chatId);
    assert.equal(old(m, "up"), false);
    assert.equal(active.ratings.get(m), "down");
    const before = writes.length;
    active.choose("temp");
    generation++;
    const temporary = { role: "assistant", content: "Temporär" };
    assert.equal(callback(temporary, [temporary])(temporary, "up"), true);
    active.record([q, temporary]);
    await flush();
    assert.equal(writes.length, before);
    assert.equal(active.ratings.get(temporary), "up");
    // Switch accounts and back, then reload the saved conversation.
    const stale = callback(temporary, [temporary]);
    render = await mount("rating-b");
    assert.equal(active.sessions.length, 0);
    render = await mount("rating-a");
    assert.equal(stale(temporary, "down"), false);
    const restored = active.sessions[0].messages;
    assert.equal(active.ratings.get(restored[1]), "down");
    active.choose(active.sessions[0].id);
    const projected = nativeMiraProviderHistory(restored);
    assert.deepEqual(projected, [q, m]);
    assert.deepEqual(JSON.parse(miraBody("rating-a", restored, "Neu")).messages, [
      q,
      m,
      { role: "user", content: "Neu" },
    ]);
    assert.equal(JSON.stringify(projected).includes("answerRating"), false);
    assert.equal(callback(restored[1], restored)(restored[1], "down"), true);
    await flush();
    assert.equal(JSON.parse(saved.get("alo.mira.rating-a"))[0].messages[1].answerRating, undefined);
    // Render actual answer controls in both themes and narrow widths, while reader is active.
    [react.useState, react.useRef, react.useEffect] = previous;
    const message = restored[1];
    let picked = [];
    for (const light of [false, true])
      for (const width of [320, 390]) {
        appearance = { light, haptic: true, sound: true };
        cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
        const ui = NativeMiraAnswerActions({
          message,
          account,
          owner: account.owner,
          reader: () => {},
          reading: { message, phase: "speaking" },
          rating: "down",
          rate: (...args) => picked.push(args),
        });
        const order = [
          "Antwort kopieren",
          "Antwort gefällt mir",
          "Antwort gefällt mir nicht",
          "Miras Antwort stoppen",
        ];
        const tree = JSON.stringify(ui);
        const positions = order.map((label) => tree.indexOf(JSON.stringify(label)));
        assert(positions.every((value, i) => value >= 0 && (i === 0 || value > positions[i - 1])));
        const up = findSpotlightButton(ui, "Antwort gefällt mir"),
          down = findSpotlightButton(ui, "Antwort gefällt mir nicht");
        assert.equal(up.props.accessibilityState.selected, false);
        assert.equal(down.props.accessibilityState.selected, true);
        assert.equal(up.props.style({ pressed: false }).minHeight, 44);
        assert.equal(
          findSpotlightButton(ui, "Miras Antwort stoppen").props.accessibilityState.selected,
          true,
        );
        up.props.onPress();
        assert.equal(picked.at(-1)[0], message);
        assert.equal(picked.at(-1)[1], "up");
      }
    const ui = NativeMiraAnswerActions({
      message,
      account,
      owner: account.owner,
      rate: () => assert.fail("disabled"),
      ratingDisabled: true,
    });
    const disabled = findSpotlightButton(ui, "Antwort gefällt mir");
    assert(disabled.props.disabled);
    disabled.props.onPress();
    console.log(
      "Native Mira private ratings, stale callbacks, A-B-A, temporary chat, reload, provider projection, active playback and JSX passed",
    );
  } finally {
    [react.useState, react.useRef, react.useEffect, vault.getItemAsync, vault.setItemAsync] =
      previous;
  }
}
verifyMiraSeasonHeader();
verifyMiraAnswerCopy()
  .then(verifyMiraAnswerReader)
  .then(verifyMiraAnswerRatings)
  .then(verifyGymWork)
  .then(verifyRecovery)
  .then(verifyWatchFileImport)
  .then(dockStorageTest)
  .then(require("./native-exercise-library-check.cjs"))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

// Native notification settings: real system status is loaded asynchronously; no request on mount.
const notificationSettings = JSON.stringify(
  load("./NativeNotificationSettings").NativeNotificationSettings(),
);
for (const label of [
  "Android-Benachrichtigungen",
  "Android-Status wird geprüft",
  "Status aktualisieren",
  "noch nicht als Android-Push",
])
  assert(notificationSettings.includes(label), label);
assert(!notificationSettings.includes("Berechtigung anfragen"));
const { normalizeNotificationReadiness, notificationActions } = load("./notification-readiness");
assert.equal(normalizeNotificationReadiness("malformed"), "failed");
assert.deepEqual(notificationActions("permission"), { request: true, app: true, channel: false });
assert.deepEqual(notificationActions("channel-disabled"), {
  request: false,
  app: true,
  channel: true,
});
assert.deepEqual(notificationActions("channel-new"), { request: false, app: true, channel: false });
for (const state of ["unsupported", "failed", "loading"]) {
  assert.deepEqual(notificationActions(state), { request: false, app: false, channel: false });
}
console.log("Native notification settings checks passed");

const priorSettingsSearchAppearance = appearance;
const priorSettingsSearchDimensions = cache["react-native"].useWindowDimensions;
try {
  require("./native-app-settings-check.cjs")({
    load,
    theme: (light) => {
      appearance = { light, haptic: true, sound: true };
    },
    width: (width) => {
      cache["react-native"].useWindowDimensions = () => ({ width, height: 800 });
    },
  });
} finally {
  appearance = priorSettingsSearchAppearance;
  cache["react-native"].useWindowDimensions = priorSettingsSearchDimensions;
}

require("./native-alarm-check.cjs")().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
