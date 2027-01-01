// Exercise the actual save handler with no network or device access.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const code = fs.readFileSync("Workout.js", "utf8");
const handler = code.slice(
  code.indexOf("  async function save()"),
  code.indexOf("  const resting ="),
);
const row = { id: "a", user_id: "one", exercise_id: "pushup", count: 5 };
async function check(mode) {
  let writes = 0,
    confirmed = 0,
    removed = 0,
    alerts = 0,
    stored = null;
  const state = {
    lock: { current: false },
    phase: "completed",
    summary: { actualReps: 5, actualDurationMs: 5000 },
    B: () => {},
    P: () => {},
    pending: null,
    session: { id: "a" },
    uid: "one",
    exercise: { id: "pushup" },
    rpe: 7,
    key: "workout.one.pushup",
    enqueue: async (key, draft) => {
      stored = draft.pending;
    },
    remove: async () => removed++,
    saved: () => confirmed++,
    Alert: { alert: () => alerts++ },
    db: {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: mode === "switch" ? "two" : "one" } } },
        }),
      },
      from(table) {
        assert.equal(table, "workouts");
        return {
          async insert(payload) {
            writes++;
            assert.deepEqual(payload, stored);
            return { error: mode === "normal" ? null : Error("connection lost") };
          },
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async maybeSingle() {
            return {
              data: mode === "lost" ? row : mode === "mismatch" ? { ...row, count: 3 } : null,
            };
          },
        };
      },
    },
  };
  const invoke = () =>
    new Function(...Object.keys(state), handler + ";return save()")(...Object.values(state));
  await Promise.all([invoke(), invoke()]);
  const success = ["lost", "normal"].includes(mode);
  assert.equal(confirmed, Number(success));
  assert.equal(removed, Number(success));
  assert.equal(alerts, Number(!success));
  assert.equal(writes, Number(mode !== "switch"));
  assert.equal(stored.id, "a");
  if (mode === "retry") {
    const first = stored;
    state.pending = first;
    mode = "normal";
    await invoke();
    assert.deepEqual(first, stored);
    assert.equal(confirmed, 1);
  }
}
Promise.all(["normal", "lost", "retry", "switch", "mismatch"].map(check))
  .then(() => console.log("5 save scenarios passed"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
