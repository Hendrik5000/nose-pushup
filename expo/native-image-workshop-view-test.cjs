const assert = require("node:assert/strict");
const fixture = require("./native-image-workshop-test-fixture.json");
module.exports = async function checkImage({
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
}) {
  const { NativeImageWorkshop } = load("./NativeImageWorkshop");
  const uid = "00000000-0000-4000-8000-000000000601",
    tone = tools(0, false);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      setDimensions({ width, height: 800, fontScale: 1.5 });
      setTheme(light);
      let valid = true,
        calls = [],
        selected = fixture;
      const bridge = {
        armImage: async (t) => {
          calls.push(["arm", t]);
          return true;
        },
        disarmImage: async (t) => {
          calls.push(["disarm", t]);
          return null;
        },
        pickImage: async (t) => {
          calls.push(["pick", t]);
          return selected;
        },
        exportImage: async (t, n, format) => {
          calls.push(["export", t, n, format]);
          return { width: n, height: Math.round(n / 2), format };
        },
      };
      const props = { uid, current: () => valid, tone, bridge },
        screen = () => render(NativeImageWorkshop, props);
      screen();
      await settle();
      let view = screen();
      assert.equal(calls.length, 1);
      assert(!text(view).includes("Bild exportieren"));
      press(view, "Foto auswählen");
      await settle();
      view = screen();
      assert.equal(
        nodes(
          view,
          (n) => n.type === "Image" && n.props.accessibilityLabel === "Lokal ausgewähltes Foto",
        ).length,
        1,
      );
      assert(text(view).includes("16 × 8 px"));
      field(view, "Längste Seite in Pixel", "8");
      view = screen();
      press(view, "PNG");
      view = screen();
      press(view, "Bild exportieren");
      await settle();
      view = screen();
      assert.deepEqual(calls[2].slice(2), [8, "png"]);
      assert(text(view).includes("Bild exportiert: 8 × 4 px."));
      selected = null;
      press(view, "Foto auswählen");
      await settle();
      view = screen();
      assert.equal(nodes(view, (n) => n.type === "Image").length, 1);
      valid = false;
      assert.equal(screen(), null);
      reset();
      await settle();
      assert(calls.some(([k]) => k === "disarm"));
    }
  reset();
  setDimensions({ width: 390, height: 800, fontScale: 1 });
  setTheme(false);
  const props = { uid, current: () => true, tone, bridge: null };
  render(NativeImageWorkshop, props);
  await settle();
  let off = render(NativeImageWorkshop, props);
  assert(text(off).includes("nicht zur Verfügung"));
  assert(
    nodes(off, (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Foto auswählen")[0]
      .props.disabled,
  );
  reset();
  console.log(
    "Image workshop actual UI 320/390/768 both themes, explicit native adapter selection/export, cancellation, stale owner and offline-disabled state",
  );
};
