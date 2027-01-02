const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
let context = { light: false, sound: true };
const react = {
  __esModule: true,
  createContext: () => ({}),
  useContext: () => context,
  forwardRef: (fn) => (props) => fn(props, null),
  createElement(type, props, ...children) {
    return typeof type === "function" ? type({ ...props, children }) : { type, props, children };
  },
};
react.default = react;
const rn = {
  Platform: { OS: "android" },
  NativeModules: {},
  View: "View",
  Text: "Text",
  Pressable: "Pressable",
  TextInput: "TextInput",
  ScrollView: "ScrollView",
};
const cache = {
  react,
  "react-native": rn,
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
};
function load(name) {
  if (cache[name]) return cache[name];
  const file = [".js", ".ts"]
    .map((ext) => path.join(__dirname, name + ext))
    .find((f) => fs.existsSync(f));
  assert(file, name);
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      ["@babel/plugin-transform-react-jsx", { runtime: "classic" }],
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  const result = {};
  new Function("exports", "require", code)(result, load);
  cache[name] = result;
  return result;
}
const { playNativeTap, pressWithNativeTap } = load("./native-haptic-feedback");
const { Pressable, TextInput } = load("./Theme");
let hits = 0,
  callbacks = 0,
  allowed = true,
  enabled = true;
const bridge = {
  tapHaptic: () => {
    hits++;
    return Promise.resolve(true);
  },
};
rn.NativeModules.AloDeviceHaptics = bridge;
const tap = () => playNativeTap({ enabled, current: () => allowed });
const callback = (arg) => {
  callbacks++;
  return arg;
};
for (const light of [false, true]) {
  context = { light, sound: false, tap };
  const button = Pressable({ onPress: callback, style: { backgroundColor: "#191919" } });
  assert.equal(button.props.style.backgroundColor, light ? "#f1f1f1" : "#191919");
  assert.equal(button.props.android_disableSound, true);
  assert.equal(button.props.onPress("result"), "result");
}
assert.equal(callbacks, 2);
assert.equal(hits, 2);
enabled = false;
Pressable({ onPress: callback }).props.onPress();
assert.equal(hits, 2);
assert.equal(callbacks, 3);
enabled = true;
allowed = false;
Pressable({ onPress: callback }).props.onPress();
assert.equal(hits, 2);
assert.equal(callbacks, 4);
allowed = true;
assert.equal(Pressable({ onPress: callback, disabled: true }).props.onPress, callback);
assert.equal(TextInput({ onPress: callback }).props.onPress, callback);
assert.equal(
  pressWithNativeTap(
    callback,
    () => {
      throw Error("I/O");
    },
    false,
  )("still works"),
  "still works",
);
playNativeTap(
  { enabled: true, current: () => true },
  {
    tapHaptic() {
      throw Error("native unavailable");
    },
  },
);
playNativeTap(
  { enabled: true, current: () => true },
  {
    tapHaptic() {
      return Promise.reject(Error("native declined"));
    },
  },
);
rn.Platform.OS = "ios";
tap();
assert.equal(hits, 2);
const source = fs.readFileSync(path.join(__dirname, "DeviceHaptics.kt"), "utf8");
assert(source.includes("performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)"));
assert(source.includes("LifecycleState.RESUMED"));
assert(source.includes("!activity.hasWindowFocus()"));
assert(source.includes("now - lastTap < 60L"));
assert(!/FLAG_IGNORE|Vibrator|VibrationEffect|setHapticFeedbackEnabled/.test(source));
const controls = fs.readFileSync(path.join(__dirname, "Control.js"), "utf8");
assert(controls.includes("enabled: ready && latest.current.haptic, current"));
console.log(
  "Native haptic input: actual Theme presses, light/dark, disabled preference, revoked owner, platform, native failure, no duplicate action, foreground-only OS feedback",
);
