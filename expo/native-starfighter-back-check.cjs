const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
let refs = [],
  state = [],
  ri = 0,
  si = 0,
  alive = true;
const react = {
  __esModule: true,
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props || {}, children };
  },
  useRef(init) {
    const i = ri++;
    return refs[i] ?? (refs[i] = { current: init });
  },
  useState(init) {
    const i = si++;
    if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
    return [
      state[i],
      (v) => {
        state[i] = typeof v === "function" ? v(state[i]) : v;
      },
    ];
  },
  // No artificial timer ticks in this unit check. The real emulator validates
  // the live game; here we exercise the real engine state and UI handlers.
  useEffect() {},
};
react.default = react;
const native = {
  AppState: { addEventListener: () => ({ remove() {} }) },
  Modal: "Modal",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
};
const svg = { __esModule: true, default: "Svg" };
for (const name of [
  "Circle",
  "Defs",
  "Ellipse",
  "G",
  "Line",
  "Path",
  "Polygon",
  "RadialGradient",
  "Rect",
  "Stop",
  "Text",
])
  svg[name] = name;
const cache = { react, "react-native": native, "react-native-svg": svg };
function load(name) {
  if (cache[name]) return cache[name];
  const file = path.join(__dirname, name.endsWith(".js") ? name : name + ".js");
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
    filename: file,
  }).code;
  new Function("exports", "require", code)(out, load);
  return (cache[name] = out);
}
const { NeonStarfighter } = load("./NeonStarfighter");
const current = () => alive;
function render() {
  ri = si = 0;
  return NeonStarfighter({ current });
}
function nodes(tree, pred) {
  if (Array.isArray(tree)) return tree.flatMap((n) => nodes(n, pred));
  if (!tree || typeof tree !== "object") return [];
  return [...(pred(tree) ? [tree] : []), ...nodes(tree.children, pred)];
}
function single(tree, pred, name) {
  const found = nodes(tree, pred);
  assert.equal(found.length, 1, name);
  return found[0];
}
function text(tree) {
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (Array.isArray(tree)) return tree.map(text).join("");
  return tree && typeof tree === "object" ? text(tree.children) : "";
}
function button(tree, name) {
  return single(tree, (n) => n.type === "Pressable" && text(n.children) === name, name);
}
const field = (tree) =>
  single(tree, (n) => n.props?.accessibilityLabel?.startsWith("Spielfeld"), "field");
const modal = (tree) => single(tree, (n) => n.type === "Modal", "modal");
let tree = render();
button(tree, "Mission starten").props.onPress();
tree = render();
single(tree, (n) => typeof n.props?.onLayout === "function", "field layout").props.onLayout({
  nativeEvent: { layout: { width: 390, height: 560 } },
});
tree = render();
assert.equal(field(tree).props.accessibilityLabel, "Spielfeld, Schiff mit Finger bewegen");
modal(tree).props.onRequestClose();
tree = render();
assert.equal(
  field(tree).props.accessibilityLabel,
  "Spielfeld, Schiff mit Finger bewegen; Position 50 %, 84 %",
);
assert.equal(field(tree).props.onStartShouldSetResponder(), false);
button(tree, "Weiter").props.onPress();
tree = render();
assert.equal(field(tree).props.onStartShouldSetResponder(), true);
field(tree).props.onResponderMove({ nativeEvent: { locationX: 292.5, locationY: 420 } });
tree = render();
modal(tree).props.onRequestClose();
tree = render();
assert.equal(
  field(tree).props.accessibilityLabel,
  "Spielfeld, Schiff mit Finger bewegen; Position 75 %, 75 %",
);
button(tree, "Weiter").props.onPress();
tree = render();
modal(tree).props.onRequestClose();
tree = render();
modal(tree).props.onRequestClose();
tree = render();
assert.equal(
  field(tree).props.onStartShouldSetResponder(),
  true,
  "Android Back resumes a paused mission",
);
single(tree, (n) => n.props?.accessibilityLabel === "Zum Hangar", "hangar").props.onPress();
tree = render();
button(tree, "Mission starten");
alive = false;
assert.equal(render(), null);
console.log(
  "Starfighter: actual fresh mission, Android Back pause/resume, touch position, explicit hangar and stale owner",
);
