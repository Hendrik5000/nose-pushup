// Exercise the session hook without Android, network traffic or real credentials.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("@babel/core");
const store = new Map();
const wait = () => new Promise((resolve) => setImmediate(resolve));
const vault = {
  getItemAsync: async (key) => store.get(key),
  setItemAsync: async (key, value) => store.set(key, value),
};
function mount(uid) {
  const state = [];
  let index = 0,
    started = false;
  const hooks = {
    useState(initial) {
      const i = index++;
      if (!started) state[i] = initial;
      return [state[i], (value) => (state[i] = value)];
    },
    useEffect(fn) {
      if (!started) fn();
    },
    useRef(initial) {
      const i = index++;
      return (state[i] ??= { current: initial });
    },
  };
  const mocks = {
    react: hooks,
    "expo-secure-store": vault,
    "expo-crypto": require("node:crypto"),
    "react-native": { Alert: { alert() {} } },
  };
  const code = transformSync(fs.readFileSync("Mira.js", "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  }).code;
  const api = {};
  new Function("require", "exports", code)((name) => mocks[name] || {}, api);
  return () => {
    index = 0;
    const value = api.useChats(uid);
    started = true;
    return value;
  };
}
async function test() {
  const a = mount("alice");
  a();
  await wait();
  assert(a().ready);
  const pair = [
    { role: "user", content: "Hallo Welt" },
    { role: "assistant", content: "Hi" },
  ];
  a().record(pair);
  await wait();
  const id = a().current;
  assert.equal(a().sessions.length, 1);
  a().label(id, { folder: "  Urlaub ", pinned: true });
  a().record([...pair, ...pair]);
  await wait();
  assert.equal(a().sessions.length, 1);
  assert.equal(a().sessions[0].messages.length, 4);
  const before = store.get("alo.mira.alice");
  a().choose("temp");
  a().record([{ role: "user", content: "privat" }]);
  await wait();
  assert.equal(store.get("alo.mira.alice"), before);
  const b = mount("bob");
  b();
  await wait();
  assert.equal(b().sessions.length, 0);
  const restored = mount("alice");
  restored();
  await wait();
  assert.equal(restored().sessions[0].id, id);
  assert.equal(restored().sessions[0].folder, "Urlaub");
  assert.equal(restored().sessions[0].pinned, true);
  restored().label(id, { folder: "" });
  assert.equal(restored().sessions[0].folder, "");
  assert.equal(restored().sessions[0].pinned, true);
  restored().remove(id);
  await wait();
  assert.equal(store.get("alo.mira.alice"), "[]");
  store.set("alo.mira.broken", "invalid");
  const broken = mount("broken");
  broken();
  await wait();
  assert.equal(broken().ready, false);
  assert.equal(store.get("alo.mira.broken"), "invalid");
  console.log("History checks passed");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
