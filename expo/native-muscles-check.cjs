const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
module.exports = async ({ load, render, reset, nodes, text, press, dimensions, theme, tools }) => {
  const {
    readNativeMuscles,
    muscleSource,
    muscleColor,
    muscleSkin,
    muscleExerciseIntent,
    takeMuscleExerciseIntent,
  } = load("./native-muscles");
  const { bodyFrom, BEST_VIEW } = load("./body-model");
  const { muscleStates, EXERCISE_FOR } = load("./muscles");
  const { workoutHistoryStartDay } = load("./workout-history");
  const { NativeMuscles } = load("./NativeMuscles");
  const { historyExercise } = load("./workout-history");
  const now = new Date("2027-01-02T12:00:00.000Z"),
    owner = "00000000-0000-4000-8000-000000000311",
    other = "00000000-0000-4000-8000-000000000312";
  const since = new Date(workoutHistoryStartDay(35, now) + "T00:00:00");
  const row = (id, exercise, day, count = 1, uid = owner) => ({
    id,
    user_id: uid,
    created_at: new Date(now.getTime() - day * 86400000).toISOString(),
    exercise_id: exercise,
    count,
  });
  const rows = [
    row("a", "pushup", 0, 10),
    row("b", "plank", 1, 60),
    row("c", "squat", 3, 7),
    row("d", "unknown", 0, 10),
  ];
  assert.deepEqual(muscleSource(rows, owner, since, now), muscleStates(rows, now));
  const states = muscleSource(rows, owner, since, now);
  assert.deepEqual(states.chest, { days: 0, week: 1, heat: 1 });
  assert.equal(states.core.days, 1);
  assert.equal(states.thighs.days, 3);
  assert.equal(states.back.days, null);
  assert.equal(bodyFrom(0).length, bodyFrom(180).length);
  assert.notDeepEqual(bodyFrom(0), bodyFrom(180));
  assert.equal(BEST_VIEW.back, 180);
  assert.notEqual(muscleColor(0, false), muscleColor(1, false));
  assert.notEqual(muscleSkin(false), muscleSkin(true));
  for (const light of [false, true])
    for (const heat of [0, 0.5, 1]) assert(/^#[0-9a-f]{6}$/.test(muscleColor(heat, light)));
  for (const invalid of [
    [row("f", "pushup", 0, 1, other)],
    [rows[0], rows[0]],
    [row("future", "squat", -1)],
    [row("old", "plank", 36)],
    [row("bad", "plank", 1, -1)],
  ])
    assert.throws(() => muscleSource(invalid, owner, since, now));
  const calls = [];
  function fake(
    data,
    auth = () => ({ data: { user: { id: owner, is_anonymous: false } }, error: null }),
  ) {
    const api = {
      auth: { getUser: async () => auth() },
      from(name) {
        calls.push(["from", name]);
        const query = {};
        for (const method of ["select", "eq", "gte", "lte", "order"])
          query[method] = (...args) => {
            calls.push([method, ...args]);
            return query;
          };
        query.range = async (...args) => {
          calls.push(["range", ...args]);
          return { data, error: null };
        };
        return query;
      },
    };
    return api;
  }
  const current = () => true;
  const res = await readNativeMuscles(fake(rows), owner, current, now);
  assert.equal(res.status, "ready");
  assert.deepEqual(res.states, states);
  assert.deepEqual(calls, [
    ["from", "workouts"],
    ["select", "id,user_id,created_at,exercise_id,count"],
    ["eq", "user_id", owner],
    ["gte", "created_at", since.toISOString()],
    ["lte", "created_at", now.toISOString()],
    ["order", "created_at", { ascending: false }],
    ["order", "id", { ascending: false }],
    ["range", 0, 499],
  ]);
  calls.length = 0;
  assert.equal(
    (
      await readNativeMuscles(
        fake(rows, () => ({ data: { user: { id: owner, is_anonymous: true } } })),
        owner,
        current,
        now,
      )
    ).status,
    "guest",
  );
  assert.equal(
    (
      await readNativeMuscles(
        fake(rows, () => ({ data: { user: { id: other, is_anonymous: false } } })),
        owner,
        current,
        now,
      )
    ).status,
    "stale",
  );
  assert.equal(calls.length, 0);
  assert.equal(
    (await readNativeMuscles(fake([row("f", "pushup", 0, 1, other)]), owner, current, now)).status,
    "failed",
  );
  let valid = true;
  const stale = fake(rows, () => {
    valid = false;
    return { data: { user: { id: owner, is_anonymous: false } } };
  });
  calls.length = 0;
  assert.equal((await readNativeMuscles(stale, owner, () => valid, now)).status, "stale");
  assert.equal(calls.length, 0);
  const ref = { current: muscleExerciseIntent("pushup", { owner, epoch: 1, current }) };
  assert.equal(
    takeMuscleExerciseIntent(ref, { owner, epoch: 1, current }),
    historyExercise("pushup").name,
  );
  assert.equal(ref.current, null);
  ref.current = muscleExerciseIntent("pushup", { owner, epoch: 1, current });
  assert.equal(takeMuscleExerciseIntent(ref, { owner: other, epoch: 1, current }), null);
  assert.equal(ref.current, null);
  ref.current = muscleExerciseIntent("pushup", { owner, epoch: 1, current });
  assert.equal(takeMuscleExerciseIntent(ref, { owner, epoch: 2, current }), null);
  assert.equal(muscleExerciseIntent("arbitrary", { owner, epoch: 1, current }), null);
  for (const id of Object.values(EXERCISE_FOR))
    assert(historyExercise(id).unit, "recognized suggestion " + id);
  // Shared Web source is exact (exercise-tone only projects the platform-neutral path).
  for (const file of ["muscles", "body-model", "exercise-tone"]) {
    const web = fs.readFileSync(path.join(__dirname, "../src/lib", file + ".ts"), "utf8").trim();
    const native = fs.readFileSync(path.join(__dirname, file + ".ts"), "utf8").trim();
    assert.equal(
      native,
      file === "exercise-tone" ? web.replace('from "./calisthenics"', 'from "./cali-paths"') : web,
    );
  }
  const settle = () => new Promise((r) => setImmediate(r));
  const liveRows = [{ ...rows[0], created_at: new Date().toISOString() }];
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      let active = true,
        opened = null;
      const database = fake(liveRows);
      const screen = () =>
        render(NativeMuscles, {
          tone: tools(0, light),
          uid: owner,
          current: () => active,
          database,
          openExercises: (id) => {
            opened = id;
          },
        });
      calls.length = 0;
      screen();
      let t = screen();
      assert.equal(calls.length, 0);
      assert(text(t).includes("35 Tage"));
      press(t, "Meine Trainings laden");
      await settle();
      t = screen();
      assert(text(t).includes("Wartet am längsten"));
      const figure = nodes(t, (n) => n.type === "Svg" && n.props.viewBox === "-46 -4 92 192")[0];
      assert(figure);
      const shapes = nodes(figure, (n) => n.type === "Ellipse");
      assert(shapes.length > 50);
      assert(shapes.some((n) => n.props.fill === muscleColor(1, light)));
      press(t, "Brust · heute trainiert");
      t = screen();
      assert(text(t).includes("Zuletzt: heute trainiert"));
      press(t, "Liegestütze in Übungen öffnen");
      assert.equal(opened, "pushup");
      press(t, "Rücken · noch nicht trainiert");
      t = screen();
      assert(text(t).includes("von hinten"));
      const shapeBack = nodes(t, (n) => n.type === "Ellipse" && n.props.onPress);
      press(t, "Rechts drehen");
      t = screen();
      assert.notDeepEqual(
        nodes(t, (n) => n.type === "Ellipse" && n.props.onPress).map((n) => n.props.cx),
        shapeBack.map((n) => n.props.cx),
      );
      const drag = nodes(t, (n) => n.type === "View" && n.props.onPanResponderGrant)[0];
      assert(drag);
      assert(!drag.props.onMoveShouldSetPanResponderCapture({}, { dx: 3, dy: 30 }));
      assert(drag.props.onMoveShouldSetPanResponderCapture({}, { dx: 50, dy: 3 }));
      drag.props.onPanResponderGrant();
      drag.props.onPanResponderMove({}, { dx: 100, dy: 1 });
      t = screen();
      assert(text(t).includes("von vorn") || text(t).includes("von der Seite"));
      active = false;
      assert.equal(screen(), null);
    }
  reset();
  console.log(
    "Native muscle map: exact Web sources, owner-filtered 35-day data, guest/invalid/stale fail closed, real SVG geometry, selection, rotation, scoped exercise link and 320/390/768 both themes",
  );
};
