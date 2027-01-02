const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { transformSync } = require("@babel/core");
let state = [],
  refs = [],
  effects = [],
  si = 0,
  ri = 0,
  ei = 0,
  pending = [],
  live = true,
  light = false;
const react = {
  __esModule: true,
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props || {}, children };
  },
  useState(init) {
    const i = si++;
    if (!(i in state)) state[i] = typeof init === "function" ? init() : init;
    return [state[i], (v) => (state[i] = v)];
  },
  useRef(init) {
    const i = ri++;
    return refs[i] ?? (refs[i] = { current: init });
  },
  useEffect(fn, deps) {
    const i = ei++;
    const old = effects[i];
    if (!old || !deps.every((v, j) => v === old.deps[j]))
      pending.push(() => {
        old?.stop?.();
        effects[i] = { deps, stop: fn() };
      });
  },
};
react.default = react;
let appStateEvent;
const cache = new Map([
  ["react", react],
  [
    "react-native",
    {
      AppState: {
        addEventListener: (_, fn) => {
          appStateEvent = fn;
          return { remove() {} };
        },
      },
    },
  ],
  ["./Theme", { View: "View", Text: "Text", Pressable: "Pressable", useTheme: () => ({ light }) }],
]);
function load(name) {
  if (cache.has(name)) return cache.get(name);
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = path.join(__dirname, name + ".js");
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  }).code;
  new Function("require", "exports", code)(load, out);
  cache.set(name, out);
  return out;
}
const { NativeMiraVoiceChoice } = load("./NativeMiraVoiceChoice");
function nodes(tree, p) {
  if (!tree) return [];
  if (Array.isArray(tree)) return tree.flatMap((x) => nodes(x, p));
  if (typeof tree !== "object") return [];
  return [...(p(tree) ? [tree] : []), ...nodes(tree.children, p)];
}
const wait = () => new Promise((r) => setImmediate(r));
async function run() {
  for (light of [false, true]) {
    effects.forEach((e) => e.stop?.());
    state = [];
    refs = [];
    effects = [];
    live = true;
    let writes = 0,
      previews = 0,
      stops = 0;
    const voice = {
      identifier: "actual-de",
      name: "Deutsch Test",
      language: "de-DE",
      quality: "Enhanced",
    };
    const props = {
      choice: { voice: "", tempo: "normal" },
      ready: true,
      error: false,
      current: () => live,
      listVoices: async () => [voice],
      saveChoice: async (value) => {
        writes++;
        props.choice = value;
        return { status: "saved" };
      },
      previewVoice(value, lang, report) {
        assert.equal(value.voice, "actual-de");
        assert.equal(lang, "de-DE");
        previews++;
        report("synthetic preview");
        return () => stops++;
      },
    };
    const render = () => {
      si = ri = ei = 0;
      pending = [];
      const tree = NativeMiraVoiceChoice(props);
      pending.forEach((fn) => fn());
      return tree;
    };
    const button = (label) => {
      const found = nodes(render(), (n) => n.props.accessibilityLabel === label);
      assert(found.length >= 1, label);
      return found[0];
    };
    const press = (label) => {
      const b = button(label);
      assert(!b.props.disabled, label);
      b.props.onPress();
    };
    render();
    await wait();
    assert(button("Übernehmen").props.disabled);
    press("Stimme auswählen");
    press("Deutsch Test · de-DE · Erweitert");
    press("Ruhig");
    assert.equal(writes, 0);
    press("Stimme anhören");
    assert.equal(previews, 1);
    appStateEvent("background");
    assert.equal(stops, 1);
    assert(JSON.stringify(render()).includes("im Hintergrund gestoppt"));
    press("Stimme anhören");
    assert.equal(previews, 2);
    press("Übernehmen");
    await wait();
    assert.equal(writes, 1);
    assert.equal(stops, 2);
    assert.equal(props.choice.voice, "actual-de");
    assert.equal(props.choice.tempo, "calm");
    assert(JSON.stringify(render()).includes("auf diesem Gerät gespeichert"));
    let cloudWrites = 0,
      cloudReads = 0,
      restores = 0;
    props.tempoCloud = { status: "ready", row: { revision: 1, value: "normal" } };
    props.saveTempoCloud = async () => {
      cloudWrites++;
      props.tempoCloud = { status: "ready", row: { revision: 2, value: props.choice.tempo } };
      return { status: "saved" };
    };
    props.loadTempoCloud = async () => {
      cloudReads++;
      props.tempoCloud = { status: "ready", row: { revision: 3, value: "brisk" } };
      return { status: "ready" };
    };
    props.applyTempoFromAccount = async () => {
      restores++;
      props.choice = { ...props.choice, tempo: props.tempoCloud.row.value };
      return { status: "saved" };
    };
    assert(JSON.stringify(render()).includes("Im Konto gespeichert: Normal"));
    press("Aktuelles Tempo im Konto speichern");
    await wait();
    assert.equal(cloudWrites, 1);
    assert(JSON.stringify(render()).includes("Im Konto gespeichert: Ruhig"));
    press("Kontotempo neu laden");
    await wait();
    assert.equal(cloudReads, 1);
    press("Kontotempo auf Gerät übernehmen");
    await wait();
    render();
    assert.equal(restores, 1);
    assert.equal(props.choice.voice, "actual-de");
    assert.equal(props.choice.tempo, "brisk");
    press("Ruhig");
    const submit = button("Übernehmen");
    live = false;
    submit.props.onPress();
    await wait();
    assert.equal(writes, 1);
  }
  effects.forEach((e) => e.stop?.());
  console.log(
    "Native voice UI: installed choice, preview, tempo, explicit save, stale owner and both themes passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
