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
  const { NativeFood } = load("./NativeFood");
  const { createFoodStore, makeFoodRows, foodTotals, foodDay, recognizeNativeMeal } =
    load("./native-food");
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002";
  let writes = 0,
    seq = 0,
    owner = a;
  const id = () => "00000000-0000-4000-8000-" + String(++seq).padStart(12, "0");
  const now = () => new Date(2027, 0, 2, 12);
  const store = createFoodStore({
    getItemAsync: async (k) => storage.get(k) ?? null,
    setItemAsync: async (k, v) => {
      writes++;
      storage.set(k, v);
    },
  });
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const day = foodDay(0, now());
  assert.equal(day, "2027-01-02");
  assert.equal(foodDay(2, now()), "2026-12-31");
  assert.equal(recognizeNativeMeal("2 Brötchen mit Käse und 200 g Quark").found.length, 3);
  assert.throws(() => makeFoodRows("Apfel und unbekanntesessen", day, "lunch", id), /prüfen/);
  const apple = makeFoodRows("100 g Apfel", day, "lunch", id)[0];
  assert.equal(apple.grams, 100);
  assert.equal(apple.kcal, 52);
  assert.equal(foodTotals([apple, apple]).kcal, 104);
  await store.add(a, () => true, [apple]);
  await assert.rejects(
    store.add(a, () => true, [apple]),
    /voll oder ungültig/,
  );
  assert.equal((await store.read(a, () => true)).length, 1);
  assert.deepEqual(await store.read(b, () => true), []);
  await assert.rejects(
    store.remove(a, () => false, apple),
    /gewechselt/,
  );
  assert.equal((await store.read(a, () => true)).length, 1);
  await store.remove(a, () => true, apple);
  for (const light of [false, true])
    for (const width of [320, 390, 768]) {
      reset();
      theme(light);
      dimensions({ width, height: 800, fontScale: 1 });
      owner = a;
      storage.delete("tools.food." + a);
      storage.delete("tools.food." + b);
      const props = { uid: a, current: () => owner === a, store, now, id, tone: tools(0, light) };
      render(NativeFood, props);
      await tick();
      let tree = render(NativeFood, props);
      assert(text(tree).includes("Noch keine Einträge"));
      field(tree, "Was gab es?", "Apfel und unbekanntesessen");
      tree = render(NativeFood, props);
      assert(text(tree).includes("Nicht erkannt"));
      const rejected = nodes(
        tree,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Eintragen",
      )[0];
      assert(rejected.props.disabled);
      field(tree, "Was gab es?", "100 g Apfel");
      tree = render(NativeFood, props);
      press(tree, "Eintragen");
      await tick();
      tree = render(NativeFood, props);
      assert(text(tree).includes("52 kcal"));
      press(tree, "Einen Tag zurück");
      tree = render(NativeFood, props);
      assert(text(tree).includes("Gestern"));
      assert(!text(tree).includes("52 kcal"));
      press(tree, "Einen Tag weiter");
      tree = render(NativeFood, props);
      press(tree, "Apfel löschen");
      await tick();
      tree = render(NativeFood, props);
      assert(!text(tree).includes("52 kcal"));
      press(tree, "Löschen rückgängig");
      await tick();
      tree = render(NativeFood, props);
      assert(text(tree).includes("52 kcal"));
      const stale = nodes(
        tree,
        (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Apfel löschen",
      )[0];
      const before = writes;
      owner = b;
      stale.props.onPress();
      await tick();
      assert.equal(writes, before);
      assert.equal(render(NativeFood, props), null);
      const other = { ...props, uid: b, current: () => owner === b };
      render(NativeFood, other);
      await tick();
      tree = render(NativeFood, other);
      assert(!text(tree).includes("52 kcal"));
    }
  reset();
  storage.delete("tools.food." + a);
  storage.delete("tools.food." + b);
};
