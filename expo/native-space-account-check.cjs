const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const { createClient } = require("@supabase/supabase-js");

let hooks = [],
  refs = [],
  effects = [],
  scheduled = [],
  hi = 0,
  ri = 0,
  ei = 0,
  light = false;
const storage = new Map();
const React = {
  __esModule: true,
  createContext: () => ({}),
  useContext: () => ({ light, sound: true }),
  forwardRef: (fn) => (props) => fn(props, null),
  Fragment: "Fragment",
  useState(initial) {
    const i = hi++;
    if (!(i in hooks)) hooks[i] = typeof initial === "function" ? initial() : initial;
    return [
      hooks[i],
      (value) => {
        hooks[i] = typeof value === "function" ? value(hooks[i]) : value;
      },
    ];
  },
  useRef(value) {
    const i = ri++;
    return refs[i] ?? (refs[i] = { current: value });
  },
  useEffect(fn, deps) {
    const i = ei++,
      old = effects[i];
    if (!old || !deps || !deps.every((d, x) => d === old.deps[x]))
      scheduled.push(() => {
        old?.dispose?.();
        effects[i] = { deps: deps ?? [], dispose: fn() };
      });
  },
  createElement(type, props, ...children) {
    return typeof type === "function"
      ? type({ ...props, children })
      : { type, props: props ?? {}, children };
  },
};
React.default = React;
const rn = {
  ...Object.fromEntries(
    ["View", "Text", "TextInput", "Pressable", "ScrollView", "Modal", "Switch"].map((k) => [k, k]),
  ),
  Platform: { OS: "android" },
  NativeModules: {},
  useColorScheme: () => "dark",
  Alert: { alert() {} },
};
const cache = {
  react: React,
  "react-native": rn,
  "expo-linear-gradient": { LinearGradient: "LinearGradient" },
  "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
  "react-native-svg": { SvgXml: "SvgXml" },
  "expo-secure-store": {
    getItemAsync: async (k) => storage.get(k) ?? null,
    setItemAsync: async (k, v) => storage.set(k, v),
  },
  "./client": {},
  "./Universe": { Universe: "Universe" },
  "./skies.json": {},
};
function load(name) {
  if (cache[name]) return cache[name];
  if (name.startsWith("lucide-react-native/")) return "Icon";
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
const { createNativeSpaceAccount, sameSpaceSchedule } = load("./native-space-account");
const { spaceScheduleToState, spaceScheduleFromState } = load("./space-schedule");
const { NativeSpaceAccount } = load("./NativeSpaceAccount");
const { useControl } = load("./Control");
const A = "00000000-0000-4000-8000-000000000001",
  B = "00000000-0000-4000-8000-000000000002";
const cloud = { chosen: "gym", auto: true, school: 420, gym: 900, gaming: 1080, night: 1260 };
const phone = { ...cloud, chosen: "night", auto: false, night: 1200 };
let owner = A,
  guest = false,
  current = true,
  reads = 0,
  rpcs = 0,
  rev = 4,
  remote = { ...cloud };
const headers = { "content-type": "application/json" };
const fakeUser = () => ({
  id: owner,
  is_anonymous: guest,
  aud: "authenticated",
  role: "authenticated",
  created_at: "2026-01-01T00:00:00Z",
  app_metadata: {},
  user_metadata: {},
});
const db = createClient("https://alo-space-test.invalid", "synthetic-publishable-key", {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: {
    fetch: async (url, init = {}) => {
      const u = new URL(String(url));
      assert.equal(u.origin, "https://alo-space-test.invalid");
      if (u.pathname === "/auth/v1/user")
        return new Response(JSON.stringify(fakeUser()), { headers });
      if (u.pathname === "/rest/v1/alo_account_preferences") {
        reads++;
        assert.equal(init.method, "GET");
        assert.equal(u.searchParams.get("user_id"), "eq." + owner);
        assert.equal(u.searchParams.get("key"), "eq.space-schedule");
        assert.equal(u.searchParams.get("select"), "user_id,key,value,revision");
        return new Response(
          JSON.stringify(
            remote === null
              ? []
              : [{ user_id: owner, key: "space-schedule", value: remote, revision: rev }],
          ),
          { headers },
        );
      }
      if (u.pathname === "/rest/v1/rpc/alo_save_account_preference") {
        rpcs++;
        const body = JSON.parse(init.body);
        assert.equal(body.p_expected_user, owner);
        assert.equal(body.p_key, "space-schedule");
        assert.deepEqual(Object.keys(body).sort(), [
          "p_expected_revision",
          "p_expected_user",
          "p_key",
          "p_value",
        ]);
        if (body.p_expected_revision !== rev) return new Response("0", { headers });
        rev++;
        remote = { ...body.p_value };
        return new Response(String(rev), { headers });
      }
      throw Error("Unexpected synthetic endpoint");
    },
  },
});
function reset() {
  effects.forEach((e) => e?.dispose?.());
  hooks = [];
  refs = [];
  effects = [];
  scheduled = [];
}
function render(Component, props) {
  hi = ri = ei = 0;
  scheduled = [];
  const tree = Component(props);
  scheduled.forEach((fn) => fn());
  return tree;
}
function nodes(node, p) {
  if (Array.isArray(node)) return node.flatMap((x) => nodes(x, p));
  if (!node || typeof node !== "object") return [];
  return [
    ...(p(node) ? [node] : []),
    ...nodes(node.children?.length ? node.children : node.props?.children, p),
  ];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  return node ? text(node.children?.length ? node.children : node.props?.children) : "";
}
function press(tree, label) {
  const found = nodes(tree, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label);
  assert.equal(found.length, 1, label);
  assert(!found[0].props.disabled, label);
  found[0].props.onPress();
}
async function settle() {
  for (let i = 0; i < 24; i++) await new Promise((r) => setImmediate(r));
}
(async () => {
  const jwt =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: A, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".fake";
  const session = await db.auth.setSession({
    access_token: jwt,
    refresh_token: "synthetic-refresh",
  });
  assert(!session.error);
  const gateway = createNativeSpaceAccount(db, { owner: A, current: () => current });
  assert.equal(reads, 0);
  assert.equal(rpcs, 0);
  assert.deepEqual(await gateway.read(), { status: "ready", row: { revision: 4, value: cloud } });
  assert.equal(rpcs, 0);
  assert.equal((await gateway.save(phone, 3)).status, "invalid");
  assert.equal(rpcs, 0);
  assert.equal((await gateway.save(phone, 4)).status, "saved");
  assert.equal(rpcs, 1);
  assert.deepEqual(remote, phone);
  assert.equal((await gateway.save(phone, 5)).status, "unchanged");
  assert.equal(rpcs, 1);
  await gateway.read();
  rev++;
  remote = { ...cloud };
  assert.equal((await gateway.save(phone, 5)).status, "conflict");
  assert.deepEqual(remote, cloud);
  const old = await gateway.read();
  rev++;
  const beforeConflictRpcs = rpcs;
  assert.equal(
    (await gateway.save({ ...phone, gaming: 1075 }, old.row.revision)).status,
    "conflict",
  );
  assert.equal(rpcs, beforeConflictRpcs + 1);
  assert.deepEqual(remote, cloud);
  const priorReads = reads;
  owner = B;
  assert.equal((await gateway.read()).status, "stale");
  assert.equal(reads, priorReads);
  owner = A;
  guest = true;
  assert.equal((await gateway.read()).status, "guest");
  assert.equal(reads, priorReads);
  guest = false;
  current = false;
  assert.equal((await gateway.read()).status, "stale");
  assert.equal(reads, priorReads);
  current = true;

  // Actual panel rendering, explicit read and apply; no RPC until a deliberate save.
  for (const mode of [false, true]) {
    reset();
    light = mode;
    let local = { ...phone },
      active = true,
      applied = 0;
    remote = { ...cloud };
    const control = () => ({
      ready: true,
      spaceAccountEpoch: 1,
      current: () => active,
      schedule: spaceScheduleToState(local),
      getSpaceSchedule: () => ({ ...local }),
      applySpaceSchedule: async (value, expected, valid) => {
        assert(sameSpaceSchedule(expected, local));
        assert(valid());
        local = { ...value };
        applied++;
        return true;
      },
    });
    const screen = () => render(NativeSpaceAccount, { uid: A, control: control(), client: db });
    const beforeReads = reads,
      beforeRpcs = rpcs;
    screen();
    let t = screen();
    assert(text(t).includes("Alo-Kontoabgleich"));
    assert.equal(reads, beforeReads);
    press(t, "Kontostand laden");
    await settle();
    t = screen();
    assert(text(t).includes("Alo-Konto"));
    assert.equal(rpcs, beforeRpcs);
    press(t, "Kontostand auf Gerät übernehmen");
    await settle();
    t = screen();
    assert.equal(applied, 1);
    assert.deepEqual(local, cloud);
    assert.equal(rpcs, beforeRpcs);
    local = { ...phone };
    t = screen();
    press(t, "Gerätestand im Konto speichern");
    await settle();
    t = screen();
    assert.equal(rpcs, beforeRpcs + 1);
    assert(text(t).includes("Im Alo-Konto gespeichert"));
    active = false;
    t = screen();
    assert.equal(t, null);
  }
  reset();

  // Actual useControl reads the existing private store; verified local restore keeps
  // all unrelated settings and refuses old leases or stale expected choices.
  storage.set(
    "alo.control." + A,
    JSON.stringify({
      schedule: spaceScheduleToState(phone),
      mode: "dark",
      sound: false,
      haptic: false,
    }),
  );
  let active = true;
  const account = { owner: A, epoch: 1, current: () => active };
  const get = () => render(() => useControl(A, account), {});
  get();
  await settle();
  let control = get();
  assert.deepEqual(control.getSpaceSchedule(), phone);
  assert.equal(
    await control.applySpaceSchedule(cloud, { ...phone, night: 1234 }, () => true),
    false,
  );
  assert.equal(await control.applySpaceSchedule(cloud, phone, () => true), true);
  control = get();
  assert.deepEqual(control.getSpaceSchedule(), cloud);
  assert.deepEqual(JSON.parse(storage.get("alo.control." + A)), {
    schedule: spaceScheduleToState(cloud),
    mode: "dark",
    sound: false,
    haptic: false,
  });
  active = false;
  assert.equal(await control.applySpaceSchedule(phone, cloud, () => true), false);
  assert.equal(storage.has("alo.control." + B), false);
  reset();
  console.log(
    "Native Spaces account: real pinned SDK synthetic auth/projection/RPC, revision conflicts, readback, guest/owner rejection, actual panel controls and verified local restore",
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
  reset();
});
