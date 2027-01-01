// Real native JSX + actual index.js composer wiring, no Android/provider or session.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("@babel/core");
const { parse } = require("@babel/parser");
const cache = {};
let slots = [],
  hook = 0;
const react = {
  useState(initial) {
    const index = hook++;
    if (!(index in slots)) slots[index] = initial;
    return [
      slots[index],
      (value) => {
        slots[index] = typeof value === "function" ? value(slots[index]) : value;
      },
    ];
  },
  useRef(value) {
    const index = hook++;
    if (!(index in slots)) slots[index] = { current: value };
    return slots[index];
  },
  useEffect() {},
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props || {}, children };
  },
};
react.default = react;
react.__esModule = true;
cache.react = react;
cache["./Theme"] = Object.fromEntries(["Pressable", "Text", "Tint", "View"].map((id) => [id, id]));
function load(name) {
  if (name.endsWith(".ts")) name = name.slice(0, -3);
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".tsx", ".ts"].map((ext) => name + ext).find((path) => fs.existsSync(path));
  assert(file, name);
  const { code } = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  });
  const result = {};
  new Function("exports", "require", code)(result, load);
  return (cache[name] = result);
}
const { NativeMiraFollowupTools } = load("./NativeMiraFollowupTools");
const { nativeMiraFollowupSnapshot, chooseNativeMiraFollowup } = load("./native-mira-followups");
const { createSpotlightAccountScope } = load("./spotlight-scope");

const source = fs.readFileSync("index.js", "utf8");
const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
const shell = ast.program.body.find(
  (node) => node.type === "FunctionDeclaration" && node.id.name === "Shell",
);
assert(shell, "Actual Native Shell is required");
const statements = shell.body.body;
function declaration(name) {
  const match = statements.find(
    (node) => node.type === "FunctionDeclaration" && node.id.name === name,
  );
  assert(match, "Missing integrated function " + name);
  return source.slice(match.start, match.end);
}
const snapshotDeclaration = statements.find(
  (node) =>
    node.type === "VariableDeclaration" && node.declarations.some((d) => d.id.name === "followups"),
);
assert(snapshotDeclaration, "Missing real native snapshot call");
let wiring = null;
function walk(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "JSXOpeningElement" && node.name.name === "NativeMiraFollowupTools")
    wiring = node;
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc") continue;
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(shell);
assert(wiring, "Native Shell must mount the actual follow-up component");
for (const [prop, binding] of [
  ["snapshot", "followups"],
  ["onChoose", "chooseFollowup"],
]) {
  const attribute = wiring.attributes.find((entry) => entry.name?.name === prop);
  assert.equal(attribute?.value?.expression?.name, binding);
}

// Execute the actual extracted Shell declarations with host refs, not a second
// implementation of composer logic. An accidental send/provider call has no
// binding and will fail the test. P is the real Native Mira composer writer.
const instantiate = new Function(
  "state",
  "nativeMiraFollowupSnapshot",
  "chooseNativeMiraFollowup",
  `
  const { account: spotlightAccount, owner: uid, readGeneration, routeNow, historyNow,
    promptRef, sending, request, liveSpeech, dictation, spokenRequest, field, store } = state;
  const { busy, talk, listening, picker } = state;
  const history = historyNow.current, prompt = promptRef.current;
  const setPrompt = value => { state.renderedPrompt = value; };
  const showPicker = value => { state.picker = value; };
  const requestAnimationFrame = fn => state.frames.push(fn);
  ${declaration("P")}
  ${declaration("followupContext")}
  ${source.slice(snapshotDeclaration.start, snapshotDeclaration.end)}
  ${declaration("chooseFollowup")}
  return { followups, chooseFollowup };
  `,
);
function fixture() {
  const scope = createSpotlightAccountScope();
  scope.update("owner");
  const history = [
    { role: "user", content: "Wie funktioniert die Berechnung?" },
    { role: "assistant", content: "Mit dieser Formel kannst du die Berechnung nachvollziehen." },
  ];
  const state = {
    scope,
    account: scope.capture("owner"),
    owner: "owner",
    readGeneration: { current: 1 },
    routeNow: { current: "Mira" },
    historyNow: { current: history },
    promptRef: { current: "" },
    renderedPrompt: "",
    sending: { current: false },
    request: { current: null },
    liveSpeech: { current: null },
    dictation: { current: null },
    spokenRequest: { current: null },
    store: { ready: true, current: "one" },
    busy: false,
    talk: false,
    listening: false,
    picker: null,
    frames: [],
    focused: 0,
  };
  state.field = {
    current: {
      focus() {
        state.focused++;
      },
    },
  };
  return state;
}
function render(runtime) {
  hook = 0;
  return NativeMiraFollowupTools({ snapshot: runtime.followups, onChoose: runtime.chooseFollowup });
}
function find(tree, label) {
  if (!tree) return undefined;
  if (Array.isArray(tree)) return tree.map((node) => find(node, label)).find(Boolean);
  if (tree.props?.accessibilityLabel === label) return tree;
  return find(tree.children, label);
}

const state = fixture();
const runtime = instantiate(state, nativeMiraFollowupSnapshot, chooseNativeMiraFollowup);
const collapsed = render(runtime);
assert.equal(find(collapsed, "Folgefragen").props.accessibilityState.expanded, false);
assert.equal(find(collapsed, "Einfach erklären"), undefined);
find(collapsed, "Folgefragen").props.onPress();
const opened = render(runtime);
assert.equal(find(opened, "Folgefragen").props.accessibilityState.expanded, true);
assert(JSON.stringify(opened).includes("Weiterfragen · nur als Entwurf"));
for (const option of runtime.followups.options) assert(find(opened, option.label), option.label);
find(opened, "Einfach erklären").props.onPress();
assert.equal(state.promptRef.current, runtime.followups.options[0].prompt);
assert.equal(state.renderedPrompt, state.promptRef.current);
assert.equal(state.frames.length, 1);
state.frames.shift()();
assert.equal(state.focused, 1);
// Repeating a stale UI tap cannot overwrite the inserted draft.
find(opened, "Annahmen prüfen").props.onPress();
assert.equal(state.renderedPrompt, runtime.followups.options[0].prompt);
assert.equal(state.frames.length, 0);

// A later input or generation/route/account change is checked by actual Shell
// refs, so old component callbacks cannot write or focus another conversation.
for (const invalidate of [
  (s) => {
    s.promptRef.current = "Neue Eingabe";
  },
  (s) => {
    s.readGeneration.current++;
  },
  (s) => {
    s.routeNow.current = "Nexus";
  },
  (s) => {
    s.sending.current = true;
  },
  (s) => {
    s.liveSpeech.current = {};
  },
  (s) => {
    s.scope.update("other");
    s.scope.update("owner");
  },
]) {
  slots = [];
  const s = fixture();
  const r = instantiate(s, nativeMiraFollowupSnapshot, chooseNativeMiraFollowup);
  find(render(r), "Folgefragen").props.onPress();
  const option = find(render(r), "Einfach erklären");
  invalidate(s);
  option.props.onPress();
  assert.equal(s.renderedPrompt, "");
  assert.equal(s.frames.length, 0);
}
slots = [];
const focusState = fixture();
const focusRuntime = instantiate(focusState, nativeMiraFollowupSnapshot, chooseNativeMiraFollowup);
find(render(focusRuntime), "Folgefragen").props.onPress();
find(render(focusRuntime), "Einfach erklären").props.onPress();
focusState.readGeneration.current++;
focusState.frames.shift()();
assert.equal(focusState.focused, 0);
console.log("Native follow-up collapsed/expanded JSX and actual guarded composer insertion passed");
