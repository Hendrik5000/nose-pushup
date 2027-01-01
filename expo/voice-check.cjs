// Exercise the actual conversation hooks with synthetic Android events. No network or microphone.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("@babel/core");
const events = {},
  slots = [],
  out = [],
  calls = [],
  cleanups = [];
let cursor = 0,
  mounted = false,
  starts = 0,
  ended = 0,
  restored = 0,
  hidden = 0,
  aborts = 0;
const react = {
  createElement(type, props, ...children) {
    return { type, props, children };
  },
  useRef(current) {
    return (slots[cursor++] ??= { current });
  },
  useState(initial) {
    const i = cursor++;
    if (!mounted) slots[i] = initial;
    return [slots[i], (v) => (slots[i] = typeof v === "function" ? v(slots[i]) : v)];
  },
  useEffect(fn) {
    if (!mounted) cleanups.push(fn());
  },
};
const mocks = {
  react,
  "react-native": {
    useWindowDimensions: () => ({ width: 390, height: 840 }),
    AppState: {
      currentState: "active",
      addEventListener(_, fn) {
        events.app = fn;
        return { remove() {} };
      },
    },
  },
  "expo-speech-recognition": {
    useSpeechRecognitionEvent: (k, fn) => (events[k] = fn),
    ExpoSpeechRecognitionModule: {
      start() {
        starts++;
      },
      stop() {},
      abort() {
        aborts++;
      },
      async requestPermissionsAsync() {
        return { granted: true };
      },
    },
  },
  "expo-speech": { speak: (value, options) => out.push({ value, options }), stop() {} },
  "./VoiceDisplay": { VoiceIsland: "Island", Transcript: "Transcript" },
};
const code = transformSync(fs.readFileSync("Composer.js", "utf8"), {
  plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
}).code;
const api = {};
new Function("require", "exports", code)((name) => mocks[name] || {}, api);
function render(small) {
  cursor = 0;
  const view = api.Conversation({
    small,
    close: () => ended++,
    restore: () => restored++,
    minimize: () => hidden++,
    cancel() {},
    send: async (text) => {
      calls.push(text);
      return "Hallo aus Berlin";
    },
  });
  mounted = true;
  return view;
}
function find(tree, match) {
  if (!tree || typeof tree !== "object") return;
  if (match(tree)) return tree;
  for (const child of tree.children || []) {
    const result = find(child, match);
    if (result) return result;
  }
}
(async () => {
  const first = render(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(starts, 1);
  events.start();
  find(first, (t) =>
    t.props?.accessibilityLabel?.startsWith("Gespräch verkleinern"),
  ).props.onPress();
  assert.equal(hidden, 1);
  assert.equal(render(true).props.phase, "listening");
  await events.result({ results: [{ transcript: "Hal" }], isFinal: false });
  assert.equal(calls.length, 0);
  await events.result({ results: [{ transcript: "Hallo" }], isFinal: true });
  assert.deepEqual(calls, ["Hallo"]);
  assert.equal(out.length, 1);
  out[0].options.onBoundary({ charIndex: 6 });
  const mini = render(true);
  assert.equal(mini.props.phase, "speaking");
  mini.props.restore();
  assert.equal(restored, 1);
  const full = render(false);
  const log = find(full, (t) => t.type === "Transcript").props;
  assert.equal(log.lines.length, 2);
  assert.equal(log.said, 6);
  assert.equal(starts, 1);
  events.app("background");
  assert.equal(render(true).props.phase, "idle");
  out[0].options.onDone();
  await events.result({ results: [{ transcript: "Ignored" }], isFinal: true });
  assert.deepEqual(calls, ["Hallo"]);
  render(true).props.end();
  assert.equal(ended, 1);
  cleanups.forEach((fn) => fn?.());
  assert(aborts >= 2);
  console.log("Voice minimize, restore, word boundary, stale callback and background stop passed");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
