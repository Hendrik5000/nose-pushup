// Host JSX fixture; no real AppState, database, network, or Android device required.
const { transformSync } = require("@babel/core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
let appearance = { light: false, haptic: true, sound: true };
let dimensions = { width: 390, height: 800, fontScale: 1 };
let values = [],
  at = 0;
const react = {
  createContext: () => ({}),
  useContext: () => appearance,
  forwardRef: (fn) => (props) => fn(props, null),
  createElement(type, props, ...children) {
    return typeof type === "function" ? type({ ...props, children }) : { type, props, children };
  },
  useState(initial) {
    const i = at++;
    if (!(i in values)) values[i] = initial;
    return [values[i], (v) => (values[i] = v)];
  },
  Fragment: "group",
  useId: () => "id",
  useEffect() {},
  useRef: (current) => ({ current }),
};
react.__esModule = true;
react.default = react;
const cache = {
  "./client": { db: {} },
  react,
  "react-native": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    ScrollView: "ScrollView",
    TextInput: "TextInput",
    AppState: { currentState: "active" },
    useWindowDimensions: () => dimensions,
    Linking: {
      openURL: async () => {
        throw Error("No external links in fixture");
      },
    },
  },
  "react-native-svg": Object.fromEntries(
    "G ClipPath Path LinearGradient RadialGradient Stop Ellipse Circle Defs Mask Rect"
      .split(" ")
      .map((key) => [key, key]),
  ),
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
};
function load(name) {
  if (name.startsWith("./") && name.endsWith(".ts")) name = name.slice(0, -3);
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".tsx", ".ts"].map((ext) => name + ext).find((p) => fs.existsSync(p));
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  const api = {};
  new Function("exports", "require", code)(api, load);
  cache[name] = api;
  return api;
}
function find(node, label) {
  if (Array.isArray(node)) return node.map((x) => find(x, label)).find(Boolean);
  if (!node || typeof node !== "object") return;
  return node.props?.accessibilityLabel === label
    ? node
    : find(node.props?.children, label) || find(node.children, label);
}
const { News } = load("./News");
const { MiraMark } = load("./Art");
const { nativeMiraMarkStops } = load("./app-icon-colors");
function pathData(node) {
  if (Array.isArray(node)) return node.flatMap(pathData);
  if (!node || typeof node !== "object") return [];
  return [
    ...(node.type === "Path" ? [node.props.d] : []),
    ...pathData(node.children?.length ? node.children : node.props?.children),
  ];
}
const { nativeSeasonSnapshot } = load("./native-season-clock");
const { createSpotlightAccountScope } = load("./spotlight-scope");
const scope = createSpotlightAccountScope();
const owner = "8d052068-4412-4c59-a10b-6dca5acba412";
scope.update(owner);
const account = scope.capture(owner);
const snapshot = nativeSeasonSnapshot(Date.parse("2027-01-01T10:00:00Z"));

for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  for (const [width, fontScale] of [
    [320, 1],
    [390, 1],
    [390, 1.5],
  ]) {
    dimensions = { width, height: 800, fontScale };
    let opened = null;
    values = ["", "all", false, { owner, items: [], status: "ready" }, 0, snapshot, false, false];
    const render = () => {
      at = 0;
      return News({
        uid: owner,
        account,
        go: (id) => {
          opened = id;
        },
      });
    };
    let panel = render(),
      json = JSON.stringify(panel);
    assert(json.includes("Was möchtest du wissen?"));
    assert(
      json.includes(
        "Artikel erstellen ist in dieser Android-Version noch nicht verfügbar. Kein KI-Aufruf.",
      ),
    );
    assert(!json.includes("Artikel erstellen lassen") && !json.includes("Event spielen"));
    assert(json.includes("#303064") && json.includes("#27274e") && json.includes("#124052"));
    const decorated = width === 390 && fontScale <= 1.25;
    assert.equal(json.includes("#c0c4ff"), decorated);
    const canonicalPaths = pathData(MiraMark({ size: 19 }));
    assert.ok(canonicalPaths.length >= 2);
    for (const path of canonicalPaths) assert.equal(json.includes(path), decorated, path);
    if (decorated) for (const stop of nativeMiraMarkStops(light)) assert(json.includes(stop), stop);
    assert(
      json.includes("Jetzt aktiv") &&
        json.includes("27. Dezember – 1. Januar") &&
        json.includes("Silvester 2027"),
    );
    assert(json.includes("Neues von Alo") && json.includes("Alo-Updates"));
    assert(json.indexOf("Sieben Events im Alo-Saisonkalender") < json.indexOf("Web-Code-Archiv"));
    const calendar = find(panel, "Event-Kalender");
    const postfach = find(panel, "Postfach");
    assert.equal(calendar.props.accessibilityState.expanded, false);
    assert(calendar.props.style({ pressed: false }).minHeight >= 44);
    assert.equal(
      json.includes('"flexDirection":"column","alignItems":"stretch"'),
      fontScale > 1.25,
    );
    assert(postfach.props.style({ pressed: false }).minHeight >= 44);
    postfach.props.onPress();
    assert.equal(opened, "Postfach");
    assert(!json.includes("Valentinswoche 2027"));
    calendar.props.onPress();
    panel = render();
    json = JSON.stringify(panel);
    assert.equal(find(panel, "Event-Kalender").props.accessibilityState.expanded, true);
    let last = -1;
    for (const entry of snapshot.upcoming) {
      const index = json.indexOf(entry.title);
      assert(index > last, entry.title);
      assert(json.includes(entry.range), entry.range);
      last = index;
    }
    assert.equal(snapshot.upcoming.length, 7);
    find(panel, "Event-Kalender").props.onPress();
    assert(!JSON.stringify(render()).includes("Valentinswoche 2027"));
    const filter = find(render(), "Filtern");
    filter.props.onPress();
    assert(JSON.stringify(render()).includes("Alo-Updates suchen"));
  }
}
scope.update(null);
at = 0;
assert.equal(News({ uid: owner, account }), null);
console.log(
  "Native News Web palette, exact unsupported disclosure, calendar/shortcut actions, seven entries, 320/390 dark/light and large-text JSX branches passed",
);
