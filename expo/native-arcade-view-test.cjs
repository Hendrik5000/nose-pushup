const assert = require("node:assert/strict");
module.exports = async function ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  tools,
  dimensions,
  theme,
  storage,
}) {
  const { createNativeArcadeEngine } = load("./native-arcade-engine");
  const { chance, gameOfDay, quizOf, logicRows, DUEL_ROUNDS } = load("./arcade");
  const { createNativeArcadeStore, mergeNativeArcadeScore, localArcadeStreak } =
    load("./native-arcade-store");
  const { NativeArcade, NativeArcadeRound } = load("./NativeArcade");
  const seed = "2027-01-02";
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(seed + "T00:00:00Z") + i * 86400000).toISOString().slice(0, 10),
  );
  assert.equal(new Set(days.map(gameOfDay)).size, 7);
  assert.deepEqual(DUEL_ROUNDS, ["quiz", "react", "logic", "timing"]);
  for (const kind of ["quiz", "logic"]) {
    const engine = createNativeArcadeEngine(kind, seed, 0);
    const questions = kind === "quiz" ? quizOf(seed) : logicRows(seed);
    for (const [i, q] of questions.entries()) {
      assert.deepEqual(engine.snapshot().question, q);
      engine.action("pick", i * 2 + 1, q.right);
      engine.action("pick", i * 2 + 1, (q.right + 1) % 4);
      engine.action("next", i * 2 + 2);
    }
    assert.equal(engine.snapshot().score, 100);
    assert.equal(engine.action("next", 20).score, 100);
  }
  const reaction = createNativeArcadeEngine("react", seed, 0);
  let ms = 0;
  for (let i = 0; i < 3; i++) {
    ms += 4000;
    assert.equal(reaction.tick(ms).phase, "go");
    reaction.action("tap", (ms += 200));
    reaction.action("tap", ++ms);
  }
  assert.equal(reaction.snapshot().score, 100);
  const early = createNativeArcadeEngine("react", seed, 0);
  for (let i = 0; i < 3; i++) {
    early.action("tap", i * 2 + 1);
    early.action("tap", i * 2 + 2);
  }
  assert.equal(early.snapshot().score, 0);
  const timing = createNativeArcadeEngine("timing", seed, 0),
    rng = chance("timing " + seed);
  ms = 0;
  for (let i = 0; i < 3; i++) {
    const speed = 1500 - i * 260 - rng() * 250;
    timing.tick(ms + speed / 2);
    ms += speed / 2;
    timing.action("tap", ms);
    timing.action("tap", ++ms);
  }
  assert.equal(timing.snapshot().score, 100);
  const memory = createNativeArcadeEngine("memory", seed, 0),
    mRng = chance("memory " + seed),
    seq = Array.from({ length: 10 }, () => Math.floor(mRng() * 4));
  ms = 0;
  for (let length = 3; length <= 10; length++) {
    for (let i = 0; i < length; i++) {
      assert.equal(memory.tick((ms += 260)).lit, seq[i]);
      memory.tick((ms += 460));
    }
    assert.equal(memory.snapshot().phase, "input");
    for (let i = 0; i < length; i++) memory.action("pad", ++ms, seq[i]);
  }
  assert.equal(memory.snapshot().score, 100);
  const badMemory = createNativeArcadeEngine("memory", seed, 0);
  ms = 0;
  for (let i = 0; i < 3; i++) {
    badMemory.tick((ms += 260));
    badMemory.tick((ms += 460));
  }
  badMemory.action("pad", ++ms, (seq[0] + 1) % 4);
  assert.equal(badMemory.snapshot().score, 0);
  const sums = createNativeArcadeEngine("sums", seed, 0);
  for (let i = 0; i < 15; i++) sums.action("answer", i + 1, String(sums.snapshot().task.result));
  sums.tick(30000);
  assert.equal(sums.snapshot().score, 100);
  const late = createNativeArcadeEngine("sums", seed, 0);
  late.action("answer", 30000, String(late.snapshot().task.result));
  assert.equal(late.snapshot().score, 0);
  const odd = createNativeArcadeEngine("odd", seed, 0);
  for (let i = 0; i < 20; i++) odd.action("pad", i + 1, odd.snapshot().board.odd);
  odd.tick(30000);
  assert.equal(odd.snapshot().score, 100);
  const interrupted = createNativeArcadeEngine("timing", seed, 0);
  interrupted.cancel();
  assert.equal(interrupted.action("tap", 10000).score, null);
  assert.throws(() => createNativeArcadeEngine("not-a-game", seed, 0));
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002";
  let owner = a,
    writes = 0;
  const store = createNativeArcadeStore({
    getItemAsync: async (k) => storage.get(k) ?? null,
    setItemAsync: async (k, v) => {
      writes++;
      storage.set(k, v);
    },
  });
  const gameEntry = { day: seed, kind: "game", scores: [75] };
  const duelEntry = { day: seed, kind: "duel", scores: [20, 40, 60, 80] };
  assert.deepEqual(mergeNativeArcadeScore([gameEntry], { ...gameEntry, scores: [50] }), [
    gameEntry,
  ]);
  assert.deepEqual(
    mergeNativeArcadeScore([duelEntry], { ...duelEntry, scores: [100, 100, 100, 100] }),
    [duelEntry],
  );
  assert.throws(() => mergeNativeArcadeScore([], { ...gameEntry, scores: [101] }));
  await store.record(a, () => true, gameEntry);
  await store.record(a, () => true, duelEntry);
  assert.equal(localArcadeStreak(await store.read(a, () => true), seed), 1);
  assert.deepEqual(await store.read(b, () => true), []);
  const before = writes;
  await assert.rejects(
    store.record(b, () => false, gameEntry),
    /gewechselt/,
  );
  assert.equal(writes, before);
  const tick = () => new Promise((r) => setImmediate(r));
  const now = () => new Date(2027, 0, 2, 12);
  for (const light of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      theme(light);
      dimensions({ width, height: 800, fontScale: 1 });
      owner = a;
      const props = {
        uid: a,
        current: () => owner === a,
        tone: tools(0, light),
        store,
        now,
        clock: () => 0,
      };
      render(NativeArcade, props);
      await tick();
      let tree = render(NativeArcade, props);
      assert(text(tree).includes("Dein Tagesbestwert: 75"));
      assert(text(tree).includes(ARCADE_GAME_NAME(load("./arcade"), gameOfDay(seed))));
      reset();
      render(NativeArcade, { ...props, duel: true });
      await tick();
      tree = render(NativeArcade, { ...props, duel: true });
      assert(text(tree).includes("200 / 400 Punkte"));
      assert(
        !nodes(
          tree,
          (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Duell beginnen",
        ).length,
      );
      reset();
      let score = null,
        calls = 0,
        time = 0;
      const roundProps = {
        game: "quiz",
        seed,
        tone: tools(0, light),
        current: () => owner === a,
        clock: () => ++time,
        done: (v) => {
          score = v;
          calls++;
        },
        cancelled() {},
      };
      tree = render(NativeArcadeRound, roundProps);
      for (let i = 0; i < 5; i++) {
        const q = quizOf(seed)[i];
        press(tree, q.answers[q.right]);
        tree = render(NativeArcadeRound, roundProps);
        assert(text(tree).includes("Richtig!"));
        press(tree, i === 4 ? "Ergebnis zeigen" : "Weiter");
        tree = render(NativeArcadeRound, roundProps);
      }
      assert.equal(score, 100);
      assert.equal(calls, 1);
    }
  reset();
  storage.delete("tools.arcade." + a);
  storage.delete("tools.arcade." + b);
};
function ARCADE_GAME_NAME(lib, id) {
  return lib.ARCADE_GAMES[id].name;
}
