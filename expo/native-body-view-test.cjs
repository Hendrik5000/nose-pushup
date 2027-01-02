const assert = require("node:assert/strict");

module.exports = async function checkBody({
  load,
  render,
  reset,
  text,
  nodes,
  press,
  field,
  dimensions: setDimensions,
  theme: setTheme,
  tools,
  hideKeyboard,
  dismissals,
}) {
  const { NativeBody, BodyTrend, bodyChipMinWidth } = load("./NativeBody"),
    { createBodyStore } = load("./native-body");
  const uid = "00000000-0000-4000-8000-000000000201",
    other = "00000000-0000-4000-8000-000000000202";
  const values = new Map();
  const storage = {
    getItemAsync: async (k) => values.get(k) ?? null,
    setItemAsync: async (k, v) => values.set(k, v),
  };
  const store = createBodyStore(storage);
  let allowed = true,
    date = "2027-01-02";
  const tone = tools(0, false),
    props = { uid, current: () => allowed, tone, today: () => date, store };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const screen = () => render(NativeBody, props);
  const control = (view, label) =>
    nodes(view, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0];
  reset();
  screen();
  await settle();
  let view = screen();
  assert(control(view, "Für heute merken").props.disabled, "no invented default");
  const edit = nodes(
    view,
    (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang",
  )[0];
  assert.equal(edit.props.returnKeyType, "done");
  assert.equal(edit.props.submitBehavior, "blurAndSubmit");
  assert.equal(
    typeof edit.props.onSubmitEditing,
    "function",
    "Done explicitly dismisses without saving",
  );
  assert.equal(edit.props.style.flexShrink, 1, "unit sits next to a bounded input");
  assert.equal(edit.props.style.width, 34, "empty input does not occupy the whole row");
  assert.equal(control(view, "Bauch").props.style.minHeight, 44);
  assert.equal(bodyChipMinWidth("Bauch", 1), 86);
  assert.equal(bodyChipMinWidth("Oberschenkel", 1), 140);
  assert(bodyChipMinWidth("Hüfte", 2) > bodyChipMinWidth("Hüfte", 1));
  // At the real 390px frame (350px inner), four first-row labels no longer squeeze together.
  const widths = ["Bauch", "Brust", "Hüfte", "Oberarm", "Oberschenkel", "Wade", "Schultern"].map(
    (k) => bodyChipMinWidth(k, 1),
  );
  assert(widths.slice(0, 3).reduce((a, b) => a + b, 0) + 16 <= 350);
  assert(widths.slice(0, 4).reduce((a, b) => a + b, 0) + 24 > 350);
  assert(widths.slice(3, 6).reduce((a, b) => a + b, 0) + 16 <= 350);
  assert(control(view, "Bauch").props.style.maxWidth === "100%");

  field(view, "Umfang", "80,5");
  view = screen();
  assert.equal(control(view, "Für heute merken").props.disabled, false);
  const expanded = nodes(
    view,
    (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang",
  )[0];
  assert(expanded.props.style.width > 34);
  assert(control(view, "Entwurf verwerfen").props.style.minHeight >= 44);
  const compactLabel = nodes(
    view,
    (n) =>
      n.type === "View" &&
      n.props.style?.flexDirection === "row" &&
      n.props.style?.justifyContent === "space-between" &&
      text(n).includes("Umfang") &&
      !!control(n, "Entwurf verwerfen"),
  );
  assert.equal(
    compactLabel.length,
    1,
    "discard must share the measurement label row, not add its own vertical section",
  );
  assert(compactLabel[0].props.style.flexWrap === "wrap", "large text can wrap");
  const hitsBefore = dismissals();
  expanded.props.onFocus();
  expanded.props.onSubmitEditing();
  assert.equal(dismissals(), hitsBefore + 1);
  assert.deepEqual(await store.read(uid, () => true), [], "Done never saves");
  expanded.props.onFocus();
  hideKeyboard();
  expanded.props.onSubmitEditing();
  assert.equal(dismissals(), hitsBefore + 1, "hide revoked the field focus lease");
  assert.deepEqual(await store.read(uid, () => true), [], "keyboard hide never saves");
  assert.equal(
    nodes(screen(), (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang")[0]
      .props.value,
    "80,5",
  );
  press(view, "Umfang erhöhen");
  view = screen();
  assert.equal(
    nodes(view, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang")[0].props
      .value,
    "81",
  );
  press(view, "Für heute merken");
  await settle();
  view = screen();
  assert(text(view).includes("Heutiger Wert gespeichert."));
  assert.equal((await store.read(uid, () => true))[0].cm, 81);
  assert.deepEqual(await store.read(other, () => true), []);
  assert(control(view, "Heutigen Wert ändern").props.disabled);
  field(view, "Umfang", "82");
  view = screen();
  press(view, "Heutigen Wert ändern");
  await settle();
  view = screen();
  assert.equal((await store.read(uid, () => true))[0].cm, 82);
  const remove = nodes(
    view,
    (n) => n.type === "Pressable" && String(n.props.accessibilityLabel).endsWith("löschen"),
  )[0];
  assert(remove);
  press(view, remove.props.accessibilityLabel);
  await settle();
  view = screen();
  assert.deepEqual(await store.read(uid, () => true), []);
  press(view, "Rückgängig");
  await settle();
  view = screen();
  assert.equal((await store.read(uid, () => true))[0].cm, 82);
  press(view, "Brust");
  view = screen();
  assert(control(view, "Für heute merken").props.disabled);
  field(view, "Umfang", "95");
  view = screen();
  press(view, "Für heute merken");
  await settle();
  view = screen();
  assert.equal((await store.read(uid, () => true)).length, 2);
  // Unsaved input stays in its own part, without creating any measurement.
  field(view, "Umfang", "96,5");
  view = screen();
  press(view, "Bauch");
  view = screen();
  assert.equal(
    nodes(view, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang")[0].props
      .value,
    "82",
  );
  press(view, "Brust");
  view = screen();
  assert.equal(
    nodes(view, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Umfang")[0].props
      .value,
    "96,5",
  );
  assert.equal((await store.read(uid, () => true)).find((r) => r.part === "Brust").cm, 95);
  press(view, "Entwurf verwerfen");
  view = screen();
  // A stale captured callback and a swapped owner cannot show or write prior values.
  const stale = view;
  allowed = false;
  field(stale, "Umfang", "96");
  assert.equal(screen(), null);
  assert.equal((await store.read(uid, () => true)).find((r) => r.part === "Brust").cm, 95);
  reset();
  allowed = true;
  const newProps = { ...props, uid: other };
  render(NativeBody, newProps);
  await settle();
  view = render(NativeBody, newProps);
  assert(control(view, "Für heute merken").props.disabled);
  assert(!text(view).includes("95 cm"));
  reset();
  let points = [
    { part: "Bauch", day: "2026-12-30", cm: 80, version: "00000000-0000-4000-8000-000000000301" },
    { part: "Bauch", day: "2027-01-02", cm: 82, version: "00000000-0000-4000-8000-000000000302" },
  ];
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      setDimensions({ width, height: 800, fontScale: 1.5 });
      setTheme(light);
      const trend = () =>
        render(BodyTrend, { rows: points, part: "Bauch", tone, current: () => true });
      let graph = trend();
      assert(text(graph).includes("82 cm"));
      assert(nodes(graph, (n) => n.type === "Path").length >= 2);
      press(graph, "Älterer Wert");
      graph = trend();
      assert(text(graph).includes("80 cm"));
    }
  reset();
  setDimensions({ width: 390, height: 800, fontScale: 1 });
  setTheme(false);
  console.log(
    "Body actual tool UI: no default save, numeric step, same-day update, remove/undo, isolated owner and accessible chart 320/390/768 both themes",
  );
};
