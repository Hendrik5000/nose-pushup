const assert = require("node:assert/strict");
module.exports = function ({ load, render, reset, nodes, text, press, theme }) {
  const { LibraryGlow, NativeToolPageHeader } = load("./NativeSurfaceGlow");
  for (const light of [false, true]) {
    reset();
    theme(light);
    let closed = 0;
    const glow = render(LibraryGlow, {});
    assert.equal(nodes(glow, (n) => n.type === "RadialGradient").length, light ? 0 : 2);
    const tree = render(NativeToolPageHeader, {
      label: "Whiteboard",
      colors: ["#aa88ee", "#7744bb"],
      Icon: "Icon",
      close: () => closed++,
    });
    const title = nodes(
      tree,
      (n) => n.type === "Text" && n.props.accessibilityRole === "header",
    )[0];
    assert.equal(text(title), "Whiteboard");
    assert.equal(title.props.style.textAlign, "center");
    const back = nodes(
      tree,
      (n) => n.type === "Pressable" && n.props.accessibilityLabel === "Werkzeug schließen",
    )[0];
    assert(back.props.style.minHeight >= 44);
    press(tree, "Werkzeug schließen");
    assert.equal(closed, 1);
  }
  reset();
};
