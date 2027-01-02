const assert = require("node:assert/strict");
module.exports = async function ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  tools,
  dimensions,
  theme,
  storage,
}) {
  const { NativeBoss } = load("./NativeBoss");
  const { NATIVE_BOSSES, createNativeBossStore, readNativeBoss, summarizeNativeBoss } =
    load("./native-boss");
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002";
  let seq = 0,
    owner = a,
    requests = 0,
    release,
    delayed = false;
  const id = () => "00000000-0000-4000-8000-" + String(++seq).padStart(12, "0");
  const start = new Date("2027-01-02T10:00:00.000Z"),
    later = new Date("2027-01-02T11:00:00.000Z");
  let time = start;
  const row = (id, exercise_id, count, patch = {}) => ({
    id,
    user_id: a,
    exercise_id,
    count,
    created_at: later.toISOString(),
    ...patch,
  });
  let values = [row("one", "pushup", 20), row("two", "burpee", 10), row("three", "plank", 60)];
  const fight = { boss: "sofa", since: start.toISOString() };
  assert.equal(summarizeNativeBoss(values, a, fight, later).own, 60);
  assert.equal(summarizeNativeBoss(values, a, fight, later).beaten, true);
  assert.equal(summarizeNativeBoss([row("unknown", "unknown", 1000)], a, fight, later).own, 0);
  assert.throws(() =>
    summarizeNativeBoss([row("one", "pushup", 20), row("one", "pushup", 20)], a, fight, later),
  );
  assert.throws(() =>
    summarizeNativeBoss([row("one", "pushup", 20, { user_id: b })], a, fight, later),
  );
  assert.throws(() =>
    summarizeNativeBoss(
      [row("one", "pushup", 20, { created_at: "2027-01-01T10:00:00Z" })],
      a,
      fight,
      later,
    ),
  );
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: owner, is_anonymous: false } }, error: null }),
    },
    from(table) {
      assert.equal(table, "workouts");
      requests++;
      const q = {
        select(cols) {
          assert.equal(cols, "id,user_id,created_at,exercise_id,count");
          return q;
        },
        eq(col, val) {
          assert.equal(col, "user_id");
          assert.equal(val, owner);
          return q;
        },
        gte() {
          return q;
        },
        lte() {
          return q;
        },
        order() {
          return q;
        },
        range(from, to) {
          assert.equal(to - from, 499);
          const snapshot = values;
          return delayed
            ? new Promise((r) => {
                release = () => r({ data: snapshot, error: null });
              })
            : Promise.resolve({ data: snapshot, error: null });
        },
      };
      return q;
    },
  };
  // Exercise the real pinned Supabase PostgREST builder with a synthetic transport.
  const { createClient } = require("@supabase/supabase-js");
  const actualRequests = [];
  const actual = createClient("https://example.test", "synthetic-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        actualRequests.push({
          url: new URL(typeof input === "string" ? input : (input.url ?? String(input))),
          method: init?.method ?? input.method ?? "GET",
        });
        return new Response(JSON.stringify(values), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  });
  actual.auth.getUser = async () => ({
    data: { user: { id: a, is_anonymous: false } },
    error: null,
  });
  const real = await readNativeBoss(actual, a, () => true, fight, later);
  assert.equal(real.summary.own, 60);
  assert.equal(actualRequests.length, 1);
  assert.equal(actualRequests[0].method, "GET");
  const url = actualRequests[0].url;
  assert.equal(url.origin, "https://example.test");
  assert.equal(url.pathname, "/rest/v1/workouts");
  assert.equal(url.searchParams.get("select"), "id,user_id,created_at,exercise_id,count");
  assert.equal(url.searchParams.get("user_id"), "eq." + a);
  assert.deepEqual(url.searchParams.getAll("created_at"), [
    "gte." + start.toISOString(),
    "lte." + later.toISOString(),
  ]);
  assert.equal(url.searchParams.get("order"), "created_at.asc,id.asc");
  assert.equal(url.searchParams.get("limit"), "500");
  const store = createNativeBossStore({
    getItemAsync: async (k) => storage.get(k) ?? null,
    setItemAsync: async (k, v) => storage.set(k, v),
  });
  const tick = () => new Promise((r) => setImmediate(r));
  const prior = await store.start(a, () => true, "", "sofa", start, id());
  await assert.rejects(
    store.win(a, () => true, prior.version, { status: "ready", summary: { beaten: true } }, id()),
    /nicht bestätigt/,
  );
  const proof = await readNativeBoss(client, a, () => true, fight, later);
  assert.equal(proof.status, "ready");
  const won = await store.win(a, () => true, prior.version, proof, id());
  assert.deepEqual(won.victories, ["sofa"]);
  await assert.rejects(
    store.start(a, () => true, won.version, "hydra", later, id()),
    /nicht begonnen/,
  );
  assert.equal((await readNativeBoss(client, b, () => true, fight, later)).status, "stale");
  storage.delete("tools.boss." + a);
  for (const light of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      theme(light);
      dimensions({ width, height: 800, fontScale: 1 });
      owner = a;
      time = start;
      requests = 0;
      delayed = false;
      storage.delete("tools.boss." + a);
      storage.delete("tools.boss." + b);
      const props = {
        uid: a,
        current: () => owner === a,
        tone: tools(0, light),
        store,
        client,
        now: () => time,
        id,
      };
      render(NativeBoss, props);
      await tick();
      let tree = render(NativeBoss, props);
      assert(text(tree).includes("Sofa-Schleim"));
      assert.equal(requests, 0);
      assert(
        nodes(
          tree,
          (n) =>
            n.type === "Pressable" && n.props.accessibilityLabel === "Ausreden-Golem, gesperrt",
        )[0].props.disabled,
      );
      press(tree, "Sofa-Schleim, 60 Leben");
      await tick();
      tree = render(NativeBoss, props);
      assert(text(tree).includes("Treffer noch nicht geprüft"));
      assert.equal(requests, 0);
      time = later;
      press(tree, "Treffer aus Training laden");
      await tick();
      tree = render(NativeBoss, props);
      assert(text(tree).includes("Boss besiegt!"));
      assert.equal(requests, 1);
      press(tree, "Ausreden-Golem, 150 Leben");
      await tick();
      tree = render(NativeBoss, props);
      delayed = true;
      press(tree, "Treffer aus Training laden");
      await tick();
      assert(release);
      owner = b;
      const next = { ...props, uid: b, current: () => owner === b };
      render(NativeBoss, next);
      release();
      await tick();
      tree = render(NativeBoss, next);
      assert(!text(tree).includes("Boss besiegt!"));
      assert(
        nodes(
          tree,
          (n) =>
            n.type === "Pressable" && n.props.accessibilityLabel === "Ausreden-Golem, gesperrt",
        )[0].props.disabled,
      );
      const stored = await store.read(a, () => true);
      assert.deepEqual(stored.victories, ["sofa"]);
      assert.equal(stored.active.boss, "golem");
    }
  reset();
  storage.delete("tools.boss." + a);
  storage.delete("tools.boss." + b);
};
