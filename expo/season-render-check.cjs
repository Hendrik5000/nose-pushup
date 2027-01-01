// Host JSX fixture; no real AppState, database, network, or Android device required.
const { transformSync } = require("@babel/core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
let appearance = { light: false, haptic: true, sound: true };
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
  useEffect() {},
};
react.__esModule = true;
react.default = react;
const cache = {
  react,
  "react-native": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    ScrollView: "ScrollView",
    TextInput: "TextInput",
    AppState: { currentState: "active" },
  },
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
const { NativeSeasonCalendar } = load("./NativeSeasonCalendar");
const { nativeSeasonSnapshot } = load("./native-season-clock");
const { createSpotlightAccountScope } = load("./spotlight-scope");
for (const light of [false, true]) {
  appearance = { light, haptic: true, sound: true };
  const scope = createSpotlightAccountScope();
  scope.update("fixture-owner");
  const account = scope.capture("fixture-owner");
  const render = () => {
    at = 0;
    return NativeSeasonCalendar({ account });
  };
  values = [nativeSeasonSnapshot(Date.parse("2026-12-31T22:59:59Z")), false, false];
  let panel = render(),
    json = JSON.stringify(panel);
  assert(
    json.includes("Jetzt aktiv") &&
      json.includes("Countdown: 00:01") &&
      json.includes("Silvester 2027"),
  );
  assert(!json.includes("Event spielen"));
  assert(json.includes("Kalenderansicht") && json.includes("noch nicht verfügbar"));
  assert(!json.includes("Valentinswoche"));
  const toggle = find(panel, "Event-Kalender");
  assert.equal(toggle.props.accessibilityState.expanded, false);
  toggle.props.onPress();
  panel = render();
  json = JSON.stringify(panel);
  assert(json.includes("Valentinswoche 2027") && json.includes("Ostern 2027"));
  assert.equal(find(panel, "Event-Kalender").props.accessibilityState.expanded, true);
  find(panel, "Event-Kalender").props.onPress();
  assert(!JSON.stringify(render()).includes("Valentinswoche"));
  values = [nativeSeasonSnapshot(Date.parse("2027-01-02T00:00:00Z")), false, false];
  json = JSON.stringify(render());
  assert(json.includes("Momentan läuft kein Feiertags-Event") && json.includes("Valentinswoche"));
  values = [null, false, false];
  assert(JSON.stringify(render()).includes("Berliner Kalenderzeit nicht verfügbar"));
  scope.update(null);
  assert.equal(render(), null);
  scope.update("fixture-owner");
  assert.equal(render(), null);
}
console.log(
  "Native season calendar dark/light JSX, disclosure, active/upcoming/fallback and stale account passed",
);
