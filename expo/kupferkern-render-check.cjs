const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("@babel/core");
let hooked = [],
  cursor = 0,
  width = 390;
const React = {
  useState(initial) {
    const i = cursor++;
    if (!Object.hasOwn(hooked, i)) hooked[i] = typeof initial === "function" ? initial() : initial;
    return [
      hooked[i],
      (v) => {
        hooked[i] = typeof v === "function" ? v(hooked[i]) : v;
      },
    ];
  },
  useRef(initial) {
    const i = cursor++;
    if (!Object.hasOwn(hooked, i)) hooked[i] = { current: initial };
    return hooked[i];
  },
  useEffect() {},
  createElement(type, props, ...children) {
    return typeof type === "function" ? type({ ...props, children }) : { type, props, children };
  },
};
React.__esModule = true;
React.default = React;
const cache = {
  react: React,
  "react-native": {
    ...Object.fromEntries(
      ["Modal", "Pressable", "ScrollView", "Text", "View"].map((key) => [key, key]),
    ),
    useWindowDimensions: () => ({ width, height: 800 }),
  },
  "react-native-svg": { __esModule: true, default: "Svg", Path: "Path", Circle: "Circle" },
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "./MarketBlocks": { useLocal: () => [{}, () => {}, true] },
  "./NativeGameSettings": { GameMenu: "GameMenu", GameControls: "GameControls" },
};
function load(name) {
  if (cache[name]) return cache[name];
  const { code } = transformSync(fs.readFileSync(name + ".js", "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  });
  const result = {};
  new Function("exports", "require", code)(result, load);
  return (cache[name] = result);
}
const { Puzzle } = load("./Kupferkern");
function nodes(root, pred) {
  if (Array.isArray(root)) return root.flatMap((item) => nodes(item, pred));
  if (!root || typeof root !== "object") return [];
  return [...(pred(root) ? [root] : []), ...nodes(root.children, pred)];
}
function contains(node, label) {
  const plain = (v) =>
    Array.isArray(v)
      ? v.map(plain).join("")
      : v && typeof v === "object"
        ? plain(v.children)
        : typeof v === "string" || typeof v === "number"
          ? String(v)
          : "";
  return plain(node).includes(label);
}
for (const viewport of [320, 390, 768]) {
  width = viewport;
  hooked = [];
  let progress = {},
    current = true;
  const options = { ready: true, value: { showHints: true, reduceMenuMotion: true } };
  function render() {
    cursor = 0;
    return Puzzle({
      progress,
      save: (value) => (progress = value),
      options,
      current: () => current,
    });
  }
  function click(label) {
    const hit = nodes(render(), (n) => n.type === "Pressable" && contains(n.children, label))[0];
    assert(hit && !hit.props.disabled, label);
    hit.props.onPress();
  }
  assert(contains(render(), "Kupferkern"));
  const first = nodes(
    render(),
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel?.includes("drehen"),
  )[0];
  assert(first);
  assert(first.props.style.width > 35);
  first.props.onPress();
  assert(contains(render(), "1 Zug"));
  click("Zurück");
  click("Pause");
  assert(contains(render(), "Rätsel pausiert"));
  click("Weiterspielen");
  click("Rätsel 1");
  assert(contains(render(), "Rätsel auswählen"));
  assert(
    nodes(render(), (n) => n.props?.accessibilityLabel === "Rätsel 4, noch gesperrt")[0].props
      .disabled,
  );
  click("Schließen");
  current = false;
  click("Hinweis (+3)");
  assert.deepEqual(progress, {});
  current = true;
  for (let i = 0; i < 10 && !progress[0]; i++) click("Hinweis (+3)");
  assert(progress[0] >= 1);
  click("Nächstes Rätsel");
  assert(contains(render(), "Rätsel 2"));
}
console.log(
  "Native Kupferkern JSX, real moves/undo, pause, level lock, stale account, solved stars, next at 320/390/768 passed",
);
