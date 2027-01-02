const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");

let slots = [],
  cursor = 0,
  pending = [],
  time = 1700000000000;
const react = {
  useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = { value: initial };
    return [
      slots[i].value,
      (value) => {
        slots[i].value = value;
      },
    ];
  },
  useRef(value) {
    return { current: value };
  },
  useEffect(effect, deps) {
    const i = cursor++;
    const old = slots[i];
    if (!old || deps.some((d, j) => !Object.is(d, old.deps[j]))) {
      pending.push(() => {
        old?.cleanup?.();
        slots[i] = { deps, cleanup: effect() };
      });
    }
  },
  createElement(type, props, ...children) {
    return { type, props: props || {}, children };
  },
  Fragment: "Fragment",
};
react.default = react;
react.__esModule = true;
const cache = {
  react,
  "react-native": { Vibration: { vibrate() {} } },
  "./Theme": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    useTheme: () => ({ haptic: false }),
  },
  "./client": {},
  "./Figure": {},
  "./Workout": {
    Button: "Button",
    copy: {},
    row: {},
    useClock: () => time,
    accent: "green",
  },
  "./NativeLiveRestTimer": { NativeLiveRestTimer: "NativeLiveRestTimer" },
};
function load(name) {
  if (cache[name]) return cache[name];
  const file = [".js", ".ts"].map((ext) => path.join(__dirname, name + ext)).find(fs.existsSync);
  assert(file, name);
  const api = {};
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  new Function("exports", "require", code)(api, load);
  return (cache[name] = api);
}
function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (!node || typeof node !== "object") return [];
  return [node, ...flatten(node.children)];
}
function view(day) {
  cursor = 0;
  pending = [];
  const nodes = flatten(load("./Program").Sets({ day }));
  pending.forEach((fn) => fn());
  return nodes;
}
const current = Date.now;
Date.now = () => time;
try {
  const day = {
    id: "synthetic-day",
    rest_s: 60,
    sets: 3,
    reps: 12,
    focus: "training",
  };
  const button = (nodes) => nodes.find((x) => x.type === "Button");
  const live = (nodes) => nodes.find((x) => x.type === "NativeLiveRestTimer");
  const set = (nodes, n) =>
    nodes.find((x) => x.props.accessibilityLabel === "Satz " + n + " von 3");
  let nodes = view(day);
  assert.equal(live(nodes), undefined);
  // A set creates a local timer only, exposing the existing explicit opt-in control.
  set(nodes, 1).props.onPress();
  nodes = view(day);
  assert.equal(live(nodes).props.deadline, time + 60_000);
  assert.match(button(nodes).props.title, /Pause beenden/);
  button(nodes).props.onPress();
  assert.equal(live(view(day)), undefined);
  // Manual start and expiry remove the mounted live-notification control.
  button(view(day)).props.onPress();
  assert.equal(live(view(day)).props.deadline, time + 60_000);
  time += 60_000;
  assert.equal(live(view(day)), undefined);
  assert.equal(live(view(day)), undefined);
  // Completing the final set ends any earlier rest; an inactive or zero rest has no control.
  slots = [];
  set(view(day), 1).props.onPress();
  set(view(day), 3).props.onPress();
  assert.equal(live(view(day)), undefined);
  slots = [];
  assert.equal(live(view({ ...day, rest_s: 0 })), undefined);
  // Invalid for the native bridge: don't offer promotion for sessions beyond 10 minutes.
  slots = [];
  const long = { ...day, rest_s: 601 };
  button(view(long)).props.onPress();
  assert.equal(live(view(long)), undefined);
  console.log("native program rest timer wiring passed");
} finally {
  Date.now = current;
}
