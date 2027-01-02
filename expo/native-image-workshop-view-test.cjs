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
        exportImage: async () => {
          throw Error("crop must not silently use legacy export");
        },
        exportCropImage: async (t, x, y, w, h, n, format) => {
          calls.push(["crop-export", t, x, y, w, h, n, format]);
          return { width: n, height: Math.round((n * h) / w), format };
        },
      };
      const props = { uid, current: () => valid, tone, bridge },
        screen = () => render(NativeImageWorkshop, props);
      screen();
      await settle();
      let view = screen();
      assert.equal(calls.length, 1);
      assert(!text(view).includes("Bild exportieren"));
      press(view, "Bild auswählen");
      await settle();
      view = screen();
      assert.equal(
        nodes(
          view,
          (n) => n.type === "Image" && n.props.accessibilityLabel === "Vorschau des Ausschnitts",
        ).length,
        1,
      );
      assert(text(view).includes("16 × 8 px"));
      press(view, "Quadrat");
      view = screen();
      assert.equal(nodes(view, (n) => n.type === "Image")[0].props.style.width, "200%");
      field(view, "Ausgabebreite in Pixel", "4");
      view = screen();
      press(view, "Bild exportieren");
      await settle();
      view = screen();
      assert.deepEqual(calls[2].slice(2), [4, 0, 8, 8, 4, "png"]);
      assert(text(view).includes("Bild exportiert: 4 × 4 px."));
      press(view, "Ausschnitt genau einstellen");
      view = screen();
      field(view, "Links in Pixel", "10");
      view = screen();
      assert(
        nodes(
          view,
          (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Bild exportieren",
        )[0].props.disabled,
      );
      assert.equal(nodes(view, (n) => n.type === "Image").length, 0);
      field(view, "Links in Pixel", "4");
      view = screen();
      press(view, "WebP");
      view = screen();
      press(view, "Bild exportieren");
      await settle();
      view = screen();
      assert.deepEqual(calls[3].slice(2), [4, 0, 8, 8, 4, "webp"]);
      selected = null;
      press(view, "Anderes Bild");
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
    nodes(off, (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Bild auswählen")[0]
      .props.disabled,
  );
  reset();
  console.log(
    "Image workshop actual UI 320/390/768 both themes, exact crop rectangle, invalid crop disabled and PNG/WebP export, cancellation, stale owner and offline-disabled state",
  );
};
