const assert = require("node:assert/strict");
const { PDFDocument } = require("pdf-lib");
module.exports = async ({ load, render, reset, nodes, text, press, dimensions, theme, tools }) => {
  const { NativePdf } = load("./NativePdf");
  const source = await PDFDocument.create();
  source.addPage([200, 300]);
  source.addPage([400, 500]);
  const base64 = await source.saveAsBase64();
  const settle = async () => {
    for (let i = 0; i < 8; i++) await new Promise((resolve) => setImmediate(resolve));
  };
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1 });
      theme(light);
      let owner = "pdf-owner",
        current = true,
        exports = [],
        picks = 0,
        disarmed = 0;
      const bridge = {
        async armPdf() {
          return true;
        },
        async disarmPdf() {
          disarmed++;
        },
        async pickPdf() {
          picks++;
          return { name: "synthetic.pdf", base64 };
        },
        async exportPdf(token, output) {
          exports.push(output);
          return true;
        },
      };
      const screen = () =>
        render(NativePdf, { tone: tools(60, light), uid: owner, current: () => current, bridge });
      screen();
      await settle();
      let tree = screen();
      assert(text(tree).includes("0 / 60 Seiten"));
      const find = (label) =>
        nodes(
          tree,
          (n) =>
            n.type === "Pressable" && (n.props.accessibilityLabel === label || text(n) === label),
        )[0];
      assert(find("PDF speichern").props.disabled);
      assert.equal(picks, 0);
      press(tree, "PDF auswählen");
      await settle();
      tree = screen();
      assert.equal(picks, 1);
      assert(text(tree).includes("2 / 60 Seiten"));
      press(tree, "Seite 2 nach oben");
      tree = screen();
      assert(text(tree).indexOf("Originalseite 2") < text(tree).indexOf("Originalseite 1"));
      press(tree, "Seite 1 drehen");
      tree = screen();
      assert(text(tree).includes("zusätzlich 90°"));
      press(tree, "Seite 2 entfernen");
      tree = screen();
      assert(text(tree).includes("1 / 60 Seiten"));
      assert.equal(exports.length, 0);
      press(tree, "PDF speichern");
      await settle();
      tree = screen();
      assert(text(tree).includes("PDF gespeichert."));
      const output = await PDFDocument.load(exports[0]);
      assert.deepEqual(
        output.getPages().map((p) => [p.getWidth(), p.getRotation().angle]),
        [[400, 90]],
      );
      owner = "other-account";
      tree = screen();
      assert(
        !text(tree).includes("synthetic.pdf"),
        "no old owner documents even before effect settles",
      );
      assert(find("PDF speichern").props.disabled);
      await settle();
      tree = screen();
      assert.equal(disarmed, 1);
      assert(text(tree).includes("0 / 60 Seiten"));
      current = false;
      tree = screen();
      assert(find("PDF auswählen").props.disabled);
    }
  reset();
  console.log(
    "PDF actual UI: explicit picker and save, page order/rotate/remove, immediate stale-owner suppression, 320/390/768 both themes",
  );
};
