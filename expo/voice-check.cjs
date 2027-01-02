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
  aborts = 0,
  stops = 0;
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
      async getPermissionsAsync() {
        return { granted: true };
      },
      async requestPermissionsAsync() {
        throw Error("Already-granted permission must not open another dialog.");
      },
    },
  },
  "expo-speech": {
    async getAvailableVoicesAsync() {
      return [{ identifier: "synthetic" }];
    },
    speak: (value, options) => out.push({ value, options }),
    async stop() {
      stops++;
    },
  },
  "./VoiceDisplay": { VoiceIsland: "Island", Transcript: "Transcript" },
  "expo-crypto": { randomUUID: require("node:crypto").randomUUID },
  "./NativeMiraLiveStatus": {
    useNativeMiraLiveStatus: () => ({ control: null }),
  },
};
function load(file) {
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  }).code;
  const api = {};
  new Function("require", "exports", code)((name) => mocks[name] || {}, api);
  return api;
}
const api = load("Composer.js");
mocks["./native-mira-voice-choice"] = load("native-mira-voice-choice.js");
const { createMiraSpeechCoordinator } = load("mira-answer-reader.js");
const coordinator = createMiraSpeechCoordinator(mocks["expo-speech"]);
const reports = [];
const owner = coordinator.createOwner({
  current: () => true,
  report: (state) => reports.push(state),
});
owner.mount();
const audio = owner.claim("live");
const flush = () => new Promise((resolve) => setImmediate(resolve));
function render(small) {
  cursor = 0;
  const view = api.Conversation({
    small,
    audio,
    close: () => {
      ended++;
      void audio.release();
    },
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
  assert.equal(await audio.ready, true);
  const first = render(false);
  await flush();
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
  await flush();
  assert.equal(out.length, 1);
  out[0].options.onStart();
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
  await flush();
  assert.equal(stops, 1);
  out[0].options.onDone();
  await events.result({ results: [{ transcript: "Ignored" }], isFinal: true });
  assert.deepEqual(calls, ["Hallo"]);
  render(true).props.end();
  assert.equal(ended, 1);
  await flush();
  assert.equal(audio.current(), false);
  // Start a real successor through the same coordinator before late Live
  // cleanup/callbacks. The old lease must never stop the new utterance.
  const answer = { role: "assistant", content: "Neue Antwort" };
  owner.start(answer, () => true);
  await flush();
  assert.equal(out.length, 2);
  assert.equal(out[1].value, answer.content);
  out[1].options.onStart();
  assert.equal(reports.at(-1).phase, "speaking");
  const stopCount = stops;
  cleanups.forEach((fn) => fn?.());
  out[0].options.onDone();
  await audio.stop();
  await flush();
  assert.equal(stops, stopCount);
  assert.equal(out.length, 2);
  assert.equal(reports.at(-1).phase, "speaking");
  assert.deepEqual(calls, ["Hallo"]);
  assert.equal(starts, 1);
  assert(aborts >= 2);
  await owner.stop();
  assert.equal(stops, stopCount + 1);
  owner.dispose();
  console.log("Voice minimize, restore, word boundary, stale callback and background stop passed");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
