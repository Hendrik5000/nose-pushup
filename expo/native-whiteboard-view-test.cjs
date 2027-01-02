const assert = require("node:assert/strict");
module.exports = async ({
  load,
  render,
  reset,
  nodes,
  text,
  press,
  field,
  dimensions,
  theme,
  tools,
}) => {
  const { NativeWhiteboard, whiteboardStore } = load("./NativeWhiteboard");
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      let owner = "board-" + width + "-" + light,
        active = true;
      const events = [];
      const exitGuard = { current: null };
      const props = () => ({
        tone: tools(60, light),
        uid: owner,
        current: () => active,
        onDrawing: (v) => events.push(v),
        exitGuard,
      });
      const screen = () => render(NativeWhiteboard, props());
      screen();
      await settle();
      let t = screen();
      const canvas = (tree) =>
        nodes(
          tree,
          (n) => n.type === "AloBoardCanvas" && n.props.accessibilityLabel === "Skizze",
        )[0];
      assert(canvas(t), width);
      assert.equal(canvas(t).props.drawEnabled, true, "registered Android canvas is touch-enabled");
      assert.equal(exitGuard.current(), "clean");
      assert.equal(canvas(t).props.style.aspectRatio, 1.5);
      assert.equal(canvas(t).props.style.backgroundColor, "#121212");
      const pageCard = nodes(
        t,
        (n) =>
          n.type === "View" &&
          n.props.style?.padding === 16 &&
          n.props.style?.backgroundColor === (light ? "#f1f1f1" : "#191919") &&
          !!canvas(n),
      );
      assert.equal(pageCard.length, 1, "same 16dp Web card padding");
      assert.equal(pageCard[0].props.style.paddingTop, 0, "Web summary starts at the card top");
      assert.equal(canvas(t).props.style.borderRadius, 18);
      const header = nodes(
        pageCard[0],
        (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Skizzeneditor schließen",
      )[0];
      assert(header, "whole summary is the close target");
      assert.equal(header.props.style.minHeight, 56);
      assert.equal(header.props.style.gap, 10);
      assert.equal(header.props.accessibilityState.expanded, true);
      assert(nodes(header, (n) => n.type === "View" && n.props.style?.width === 26).length === 1);
      const titleField = nodes(
        pageCard[0],
        (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Titel",
      )[0];
      assert.equal(titleField.props.style.paddingVertical, 7);
      assert.equal(titleField.props.style.minHeight, 44);
      const button = (label) =>
        nodes(t, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0];
      for (const action of [
        "Weiß",
        "Blau",
        "Grün",
        "Gelb",
        "Rot",
        "Radierer",
        "Letzten Strich zurücknehmen",
        "Zeichnung leeren",
      ]) {
        assert(button(action), action);
        assert.equal(button(action).props.style.width, "23%");
        assert(button(action).props.style.minHeight >= 44);
      }
      assert(button("Letzten Strich zurücknehmen").props.disabled);
      assert(button("Zeichnung leeren").props.disabled);
      press(t, "Zeichnen mit Richtungstasten");
      t = screen();
      press(t, "Stift aufsetzen");
      t = screen();
      assert.equal(canvas(t).props.drawEnabled, false);
      assert.equal(canvas(t).props.onStartShouldSetResponder(), false);
      press(t, "Stift abheben");
      t = screen();
      assert.equal(canvas(t).props.drawEnabled, true);
      press(t, "Letzten Strich zurücknehmen");
      t = screen();
      press(t, "Zeichnen mit Richtungstasten");
      t = screen();
      canvas(t).props.onLayout({ nativeEvent: { layout: { width: 300, height: 200 } } });
      press(t, "Blau");
      t = screen();
      assert(button("Blau").props.accessibilityState.selected);
      assert(!button("Weiß").props.accessibilityState.selected);
      const touch = (x, y) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
      canvas(t).props.onResponderGrant(touch(10, 20));
      canvas(t).props.onResponderMove(touch(100, 150));
      assert.equal(exitGuard.current(), "blocked");
      canvas(t).props.onResponderRelease();
      t = screen();
      assert.equal(exitGuard.current(), "draft");
      let paths = nodes(t, (n) => n.type === "Path");
      assert.equal(paths.length, 1);
      assert.equal(paths[0].props.stroke, "#7cc7ff");
      assert.equal(paths[0].props.d, "M30 60 L300 450");
      assert(events.includes(true) && events.at(-1) === false);
      press(t, "Radierer");
      t = screen();
      canvas(t).props.onResponderGrant(touch(50, 50));
      canvas(t).props.onResponderRelease();
      t = screen();
      assert.equal(nodes(t, (n) => n.type === "Path").at(-1).props.strokeWidth, 44);
      press(t, "Letzten Strich zurücknehmen");
      t = screen();
      assert.equal(nodes(t, (n) => n.type === "Path").length, 1);
      press(t, "Zeichnung leeren");
      t = screen();
      assert.equal(nodes(t, (n) => n.type === "Path").length, 0);
      press(t, "Letzten Strich zurücknehmen");
      t = screen();
      assert.equal(nodes(t, (n) => n.type === "Path").length, 1);
      field(t, "Titel", "Testskizze");
      t = screen();
      field(t, "Text oder Link", "Nur synthetisch");
      t = screen();
      press(t, "Skizzeneditor schließen");
      t = screen();
      assert(!canvas(t), "summary collapses without saving");
      assert.equal(exitGuard.current(), "draft");
      assert.deepEqual(await whiteboardStore.read(owner, () => true), []);
      press(t, "Entwurf öffnen");
      t = screen();
      assert(canvas(t), "real draft reopens");
      assert.equal(nodes(t, (n) => n.type === "Path").length, 1);
      assert.equal(
        nodes(t, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Titel")[0].props
          .value,
        "Testskizze",
      );
      press(t, "Speichern");
      assert.equal(exitGuard.current(), "blocked");
      await settle();
      t = screen();
      assert(text(t).includes("Auf diesem Gerät gespeichert."));
      assert.equal(exitGuard.current(), "clean");
      const [saved] = await whiteboardStore.read(owner, () => true);
      assert.equal(saved.title, "Testskizze");
      assert.equal(saved.strokes.length, 1);
      press(t, "Testskizze bearbeiten");
      t = screen();
      assert.equal(
        nodes(t, (n) => n.type === "TextInput" && n.props.accessibilityLabel === "Titel")[0].props
          .value,
        "Testskizze",
      );
      owner += "other";
      t = screen();
      assert(!text(t).includes("Testskizze"));
      await settle();
      t = screen();
      assert.equal((await whiteboardStore.read(owner, () => true)).length, 0);
      assert(!text(t).includes("Nur synthetisch"));
      active = false;
      assert.equal(exitGuard.current(), "blocked");
      t = screen();
      assert(!canvas(t));
    }
  reset();
  console.log(
    "Whiteboard actual UI: original 3:2 canvas, strokes and eraser, undo/clear, local saving and account switch at 320/390/768 both themes",
  );
};
