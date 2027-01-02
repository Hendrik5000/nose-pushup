const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { transformSync } = require("@babel/core");
let state = [],
  refs = [],
  si = 0,
  ri = 0,
  cleanup,
  live = true,
  light = false,
  mounted = false,
  seq = 0;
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
  useEffect(fn) {
    if (!mounted) {
      mounted = true;
      cleanup = fn();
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
      TextInput: "TextInput",
      Pressable: "Pressable",
      useTheme: () => ({ light }),
    },
  ],
  ["expo-crypto", { randomUUID: () => "synthetic-" + ++seq }],
]);
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.join(__dirname, name + ".js");
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  }).code;
  new Function("require", "exports", code)(load, out);
  cache.set(name, out);
  return out;
}
const { NativeMiraMemorySettings } = load("./NativeMiraMemorySettings");
function nodes(tree, p) {
  if (!tree) return [];
  if (Array.isArray(tree)) return tree.flatMap((x) => nodes(x, p));
  if (typeof tree !== "object") return [];
  return [...(p(tree) ? [tree] : []), ...nodes(tree.children, p)];
}
const owner = "11111111-2222-4333-8444-555555555555",
  wait = () => new Promise((r) => setImmediate(r));
async function run() {
  for (light of [false, true]) {
    cleanup?.();
    mounted = false;
    state = [];
    refs = [];
    live = true;
    let writes = 0,
      reads = 0,
      rows = [];
    const client = {
      auth: {
        getUser: async () => ({ data: { user: { id: owner, is_anonymous: false } }, error: null }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => {
                reads++;
                return { data: structuredClone(rows), error: null };
              },
            }),
          }),
        }),
      }),
      rpc: async (name, args) => {
        writes++;
        if (name === "mira_memory_save_for_owner") {
          const prior = rows.find((x) => x.id === args.p_id);
          if (prior) {
            assert.equal(prior.text, args.p_expected_text);
            prior.text = args.p_text;
            prior.source = args.p_source;
          } else
            rows.unshift({
              user_id: owner,
              id: args.p_id,
              text: args.p_text,
              created_at: args.p_created_at,
              source: args.p_source,
            });
        } else rows = rows.filter((x) => !args.p_ids.includes(x.id));
        return { data: true, error: null };
      },
    };
    const current = () => live,
      props = { client, account: { owner, epoch: 1, current }, current };
    const render = () => {
      si = ri = 0;
      return NativeMiraMemorySettings(props);
    };
    const node = (label) => {
        const f = nodes(render(), (n) => n.props.accessibilityLabel === label);
        assert.equal(f.length, 1, label);
        return f[0];
      },
      press = (label) => {
        const b = node(label);
        assert(!b.props.disabled, label);
        b.props.onPress();
      };
    render();
    await wait();
    assert.equal(reads, 0);
    assert.equal(writes, 0);
    press("Kontonotizen laden");
    await wait();
    assert.equal(reads, 1);
    assert(node("Notiz im Konto speichern").props.disabled);
    node("Erinnerungstext").props.onChangeText("Kurze Antworten");
    press("Notiz im Konto speichern");
    await wait();
    assert.equal(writes, 1);
    const id = rows[0].id;
    press("Notiz bearbeiten: " + id);
    node("Erinnerungstext").props.onChangeText("Direkte Antworten");
    press("Änderung speichern");
    await wait();
    assert.equal(writes, 2);
    assert.equal(rows[0].text, "Direkte Antworten");
    press("Notiz löschen: " + id);
    assert.equal(writes, 2);
    press("Abbrechen");
    assert.equal(rows.length, 1);
    press("Notiz löschen: " + id);
    press("Notiz endgültig löschen");
    await wait();
    assert.equal(writes, 3);
    assert.equal(rows.length, 0);
    node("Erinnerungstext").props.onChangeText("nicht senden");
    const stale = node("Notiz im Konto speichern");
    live = false;
    stale.props.onPress();
    await wait();
    assert.equal(writes, 3);
  }
  cleanup?.();
  console.log(
    "Native Memory UI: explicit load, add, edit, confirm one deletion, cancel and stale account in both themes passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
