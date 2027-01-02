const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
let state = [],
  refs = [],
  si = 0,
  ri = 0,
  mounted = false,
  effect,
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
  useRef(initial) {
    const i = ri++;
    return refs[i] ?? (refs[i] = { current: initial });
  },
  useEffect(fn) {
    if (!mounted) {
      mounted = true;
      effect = fn();
    }
  },
};
react.default = react;
const cache = new Map([
  ["react", react],
  [
    "./Theme",
    {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      useTheme: () => ({ light }),
    },
  ],
]);
function load(name) {
  if (cache.has(name)) return cache.get(name);
  if (name.startsWith("lucide-react-native/")) return "Icon";
  const file = [".js", ".ts"].map((ext) => path.join(__dirname, name + ext)).find(fs.existsSync);
  assert(file, name);
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  new Function("require", "exports", code)(load, out);
  cache.set(name, out);
  return out;
}
const { NativeMiraReplySettings } = load("./NativeMiraReplySettings");
function nodes(tree, p) {
  if (!tree) return [];
  if (Array.isArray(tree)) return tree.flatMap((x) => nodes(x, p));
  if (typeof tree !== "object") return [];
  return [...(p(tree) ? [tree] : []), ...nodes(tree.children, p)];
}
const owner = "11111111-2222-4333-8444-555555555555";
const wait = () => new Promise((r) => setImmediate(r));
async function run() {
  for (light of [false, true]) {
    effect?.();
    mounted = false;
    state = [];
    refs = [];
    live = true;
    let writes = 0,
      row = null;
    const client = {
      auth: {
        getUser: async () => ({
          data: { user: { id: owner, is_anonymous: false } },
          error: null,
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
        }),
      }),
      rpc: async (_, args) => {
        writes++;
        row = {
          user_id: owner,
          key: "mira-reply",
          value: args.p_value,
          revision: args.p_expected_revision + 1,
        };
        return { data: row.revision, error: null };
      },
    };
    const current = () => live;
    const props = { client, account: { owner, epoch: 1, current }, current };
    const render = () => {
      si = ri = 0;
      return NativeMiraReplySettings(props);
    };
    const button = (label) => {
      const found = nodes(render(), (n) => n.props.accessibilityLabel === label);
      assert.equal(found.length, 1, label);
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
    press("Antwortsprache");
    press("Englisch");
    assert.equal(writes, 0);
    press("Antwortstil ansehen");
    assert(JSON.stringify(render()).includes("What is a prime number?"));
    press("Änderungen verwerfen");
    assert(button("Übernehmen").props.disabled);
    assert.equal(writes, 0);
    press("Antwortlänge");
    press("Ausführlich");
    press("Übernehmen");
    await wait();
    assert.equal(writes, 1);
    assert.equal(row.value.length, "detailed");
    assert(JSON.stringify(render()).includes("Antwortstil im Konto gespeichert."));
    press("Ton");
    press("Direkt");
    const submit = button("Übernehmen");
    live = false;
    submit.props.onPress();
    await wait();
    assert.equal(writes, 1);
    effect?.();
  }
  console.log(
    "Native reply settings: real select, draft, fixed preview, discard, explicit save and stale owner both themes passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
