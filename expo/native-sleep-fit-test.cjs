const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async function checkSleepFit({
  load,
  render,
  reset,
  text,
  nodes,
  press,
  dimensions: setDimensions,
  theme: setTheme,
  tools,
}) {
  // Check canonical Web code, with only the pre-existing platform-neutral
  // calisthenics path projection. The build's sync-web.cjs owns these files.
  const prettier = require("prettier");
  for (const name of [
    "training-dates.ts",
    "workout-history.ts",
    "training-tools.ts",
    "cali-paths.ts",
  ]) {
    const target = path.join(__dirname, name);
    let source = fs.readFileSync(
      path.join(__dirname, "../src/lib", name === "cali-paths.ts" ? "calisthenics.ts" : name),
      "utf8",
    );
    if (name === "cali-paths.ts")
      source = source.slice(
        source.indexOf("export type CaliUnit"),
        source.indexOf("export type FatigueLevel"),
      );
    if (name === "workout-history.ts")
      source = source.replace('"./calisthenics"', '"./cali-paths"');
    const config = await prettier.resolveConfig(target);
    assert.equal(
      fs.readFileSync(target, "utf8"),
      await prettier.format(source, { ...config, filepath: target }),
      name,
    );
  }
  const { summarizeNativeSleepFit, readNativeSleepFit } = load("./native-sleep-fit");
  const { SleepFitResult, NativeSleepFit } = load("./NativeSleepFit");
  const uid = "af3905a2-f1da-437c-baeb-756d0dd22745";
  const foreign = "af3905a2-f1da-437c-baeb-756d0dd22746";
  const created = new Date(2027, 0, 2, 12, 0, 0);
  const since = new Date(created.getTime() - 90 * 86400000);
  const { localDateKey } = load("./training-dates");
  const days = Array.from({ length: 6 }, (_, i) => new Date(2026, 11, 20 + i, 12));
  const workouts = days.map((d, i) => ({
    id: String(i),
    user_id: uid,
    created_at: d.toISOString(),
    exercise_id: i === 1 ? "cali_pseudo_pushup" : "pushup",
    count: i < 3 ? 30 : 20,
  }));
  workouts.push({ ...workouts[0], id: "plank", exercise_id: "plank", count: 1000 });
  workouts.push({ ...workouts[0], id: "unknown", exercise_id: "future", count: 1000 });
  const nights = days.map((d, i) => ({
    user_id: uid,
    day: localDateKey(d),
    sleep_min: i < 3 ? 480 : 360,
  }));
  const summary = summarizeNativeSleepFit(workouts, nights, uid, since, created);
  assert.deepEqual(summary, {
    ready: true,
    long: { days: 3, reps: 30 },
    short: { days: 3, reps: 20 },
  });
  assert.deepEqual(summarizeNativeSleepFit(workouts, nights.slice(0, 2), uid, since, created), {
    ready: false,
    long: 2,
    short: 0,
    least: 3,
  });
  assert.throws(() =>
    summarizeNativeSleepFit(workouts, [...nights, nights[0]], uid, since, created),
  );
  assert.throws(() =>
    summarizeNativeSleepFit(workouts, [{ ...nights[0], user_id: foreign }], uid, since, created),
  );
  assert.throws(() =>
    summarizeNativeSleepFit([{ ...workouts[0], user_id: foreign }], nights, uid, since, created),
  );
  assert.throws(() =>
    summarizeNativeSleepFit([...workouts, workouts[0]], nights, uid, since, created),
  );
  assert.throws(() =>
    summarizeNativeSleepFit(workouts, [{ ...nights[0], sleep_min: 2000 }], uid, since, created),
  );

  assert.throws(() =>
    summarizeNativeSleepFit(
      [{ ...workouts[0], created_at: new Date(since.getTime() - 1).toISOString() }],
      nights,
      uid,
      since,
      created,
    ),
  );
  assert.throws(() =>
    summarizeNativeSleepFit(workouts, [{ ...nights[0], day: "2026-02-30" }], uid, since, created),
  );
  assert.throws(() =>
    summarizeNativeSleepFit([{ ...workouts[0], count: Infinity }], nights, uid, since, created),
  );

  let fixedClock = true;
  let valid = true,
    user = { id: uid, is_anonymous: false },
    requests = [],
    failure = "",
    workload = workouts,
    readings = nights;
  const db = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      requests.push(table);
      let owner, start, end, selected;
      const check = () => {
        assert.equal(owner, uid);
        if (fixedClock)
          assert.equal(start, table === "workouts" ? since.toISOString() : localDateKey(since));
        if (fixedClock)
          assert.equal(end, table === "workouts" ? created.toISOString() : localDateKey(created));
        assert(selected.includes("user_id"));
      };
      return {
        select(s) {
          selected = s;
          return this;
        },
        eq(key, value) {
          assert.equal(key, "user_id");
          owner = value;
          return this;
        },
        gte(key, value) {
          start = value;
          return this;
        },
        lte(key, value) {
          end = value;
          return this;
        },
        order() {
          return this;
        },
        range(from, to) {
          check();
          assert.equal(table, "workouts");
          return Promise.resolve(
            failure === "workouts" ? { error: true } : { data: workload.slice(from, to + 1) },
          );
        },
        limit(limit) {
          check();
          assert.equal(table, "health_entries");
          assert.equal(limit, 92);
          return Promise.resolve(failure === "health" ? { error: true } : { data: readings });
        },
      };
    },
  };
  const read = () => readNativeSleepFit(db, uid, () => valid, created);
  assert.deepEqual(await read(), { status: "ready", summary });
  assert.deepEqual(requests, ["workouts", "health_entries"]);
  requests = [];
  user = { id: uid, is_anonymous: true };
  assert.equal((await read()).status, "guest");
  assert.deepEqual(requests, []);
  user = { id: foreign, is_anonymous: false };
  assert.equal((await read()).status, "stale");
  assert.deepEqual(requests, []);
  user = { id: uid, is_anonymous: false };
  valid = false;
  assert.equal((await read()).status, "stale");
  assert.deepEqual(requests, []);
  valid = true;
  failure = "health";
  assert.equal((await read()).status, "failed");
  failure = "";
  readings = [{ ...nights[0], user_id: foreign }];
  assert.equal((await read()).status, "failed");
  readings = nights;
  const bulk = Array.from({ length: 501 }, (_, i) => ({
    ...workouts[0],
    id: "bulk" + i,
    count: 1,
  }));
  workload = bulk;
  requests = [];
  assert.equal((await read()).status, "ready");
  assert.deepEqual(requests, ["workouts", "workouts", "health_entries"]);
  workload = workouts;
  const originalFrom = db.from;
  db.from = (table) => {
    const q = originalFrom(table);
    if (table === "workouts") {
      const first = q.range;
      q.range = (...args) => {
        const p = first(...args);
        valid = false;
        return p;
      };
    }
    return q;
  };
  requests = [];
  assert.equal((await read()).status, "stale");
  assert.deepEqual(requests, ["workouts"]);
  db.from = originalFrom;
  valid = true;
  const tone = tools(0, false);
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      setDimensions({ width, height: 800, fontScale: 1.5 });
      setTheme(light);
      const show = render(SleepFitResult, { summary, tone });
      assert(text(show).includes("50 % mehr Wiederholungen"));
      assert(text(show).includes("3 Trainingstage"));
      const no = render(SleepFitResult, {
        summary: { ready: false, long: 2, short: 0, least: 3 },
        tone,
      });
      assert(text(no).includes("2/3"));
      assert(text(no).includes("0/3"));
    }
  reset();
  setDimensions({ width: 390, height: 800, fontScale: 1 });
  setTheme(false);
  fixedClock = false;
  workload = [];
  readings = [];
  const props = { uid, current: () => valid, tone, database: db };
  const screen = () => render(NativeSleepFit, props);
  requests = [];
  screen();
  const firstView = screen();
  assert(text(firstView).includes("Meine Werte vergleichen"));
  assert.equal(requests.length, 0);
  press(firstView, "Meine Werte vergleichen");
  await new Promise((resolve) => setImmediate(resolve));
  assert(text(screen()).includes("Noch zu wenige Tage"));
  assert.deepEqual(requests, ["workouts", "health_entries"]);
  const refresh = nodes(
    screen(),
    (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Neu laden",
  )[0];
  assert(refresh && refresh.props.style.minHeight >= 44);
  assert.equal(refresh.props.style.alignSelf, "flex-end");
  assert.equal(requests.length, 2, "compact refresh is still explicitly initiated");
  press(screen(), "Neu laden");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(requests, ["workouts", "health_entries", "workouts", "health_entries"]);
  valid = false;
  assert.equal(screen(), null);
  reset();
  console.log(
    "Sleep & Training: exact Web sources, actual UI 320/390/768, real owner-scoped query contract and synthetic stale/guest/partial tests passed",
  );
};
