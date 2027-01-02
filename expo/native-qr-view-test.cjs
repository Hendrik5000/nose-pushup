const assert = require("node:assert/strict");
const zxing = require("@zxing/library");
const fs = require("node:fs");
const path = require("node:path");
module.exports = async ({
  load,
  render,
  renderUntilSettled,
  reset,
  nodes,
  text,
  press,
  field,
  dimensions,
  theme,
  tools,
}) => {
  for (const [pkg, license, local] of [
    ["@zxing/library", "LICENSE", "ZXING-LIBRARY-0.23.0.txt"],
    ["@zxing/text-encoding", "LICENSE.md", "ZXING-TEXT-ENCODING-0.9.0.txt"],
    ["ts-custom-error", "LICENSE", "TS-CUSTOM-ERROR-3.3.1.txt"],
  ]) {
    const installed = path.dirname(require.resolve(pkg + "/package.json"));
    assert.deepEqual(
      fs.readFileSync(path.join(installed, license)),
      fs.readFileSync(path.join(__dirname, "licenses", local)),
    );
  }
  const { nativeQrMatrix, nativeQrPath, qrUtf8 } = load("./native-qr");
  const { NativeQr } = load("./NativeQr");
  const { qrExportMask, validQrMask, exportQrDocument } = load("./native-qr-export");
  const {
    QRCodeWriter,
    BarcodeFormat,
    EncodeHintType,
    ZXingStringEncoding,
    BinaryBitmap,
    HybridBinarizer,
    RGBLuminanceSource,
    QRCodeReader,
  } = zxing;
  assert.deepEqual([...qrUtf8("Grüße 🌍")], [...new TextEncoder().encode("Grüße 🌍")]);
  for (const bad of ["", " ", "a".repeat(1201), "🌍".repeat(301), "\ud800"])
    assert.throws(() => qrUtf8(bad));
  assert.equal(qrUtf8("🌍".repeat(300)).length, 1200);
  const oldEncoder = global.TextEncoder;
  for (const input of [
    "1234567890",
    "Alo QR",
    "Grüße 🌍 友",
    "https://example.test/a?b=c",
    "x".repeat(1200),
  ]) {
    // Exact Web generator result, computed with native Node TextEncoder available.
    const expected = new QRCodeWriter().encode(
      input,
      BarcodeFormat.QR_CODE,
      512,
      512,
      new Map([[EncodeHintType.CHARACTER_SET, "UTF-8"]]),
    );
    const originalHook = ZXingStringEncoding.customEncoder;
    let matrix;
    try {
      global.TextEncoder = undefined;
      matrix = nativeQrMatrix(input);
    } finally {
      global.TextEncoder = oldEncoder;
    }
    assert.equal(ZXingStringEncoding.customEncoder, originalHook);
    const { size, path } = nativeQrPath(matrix);
    const exported = qrExportMask(matrix);
    assert.equal(exported.size, size);
    assert(validQrMask(size, exported.mask));
    assert(!validQrMask(size, "1" + exported.mask.slice(1)));
    assert(path.startsWith("M"));
    const pixels = new Uint8ClampedArray(512 * 512).fill(255);
    // Expand the actual SVG run path into its module matrix, then nearest-neighbor pixels.
    const painted = new Set();
    for (const match of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)) {
      const [, x, y, n, back] = match.map(Number);
      assert.equal(n, back);
      for (let i = 0; i < n; i++) painted.add(y * size + x + i);
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        assert.equal(
          painted.has(y * size + x),
          matrix.get(x, y),
          "actual SVG is exact QR bit matrix",
        );
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        assert.equal(
          exported.mask[y * size + x] === "1",
          matrix.get(x, y),
          "export and display use identical modules",
        );
    const scale = Math.floor(512 / size),
      quiet = 4,
      // Minimal matrix includes a four-module quiet zone. Web writer centers the data matrix.
      off = Math.floor((512 - (size - quiet * 2) * scale) / 2) - quiet * scale;
    for (const n of painted) {
      const x = n % size,
        y = Math.floor(n / size);
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++)
          pixels[(off + y * scale + dy) * 512 + off + x * scale + dx] = 0;
    }
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) assert.equal(pixels[y * 512 + x] === 0, expected.get(x, y));
    const decoded = new QRCodeReader()
      .decode(
        new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, 512, 512))),
        new Map(),
      )
      .getText();
    assert.equal(decoded, input, "ZXing reader verifies actual rendered QR");
  }
  let allowed = true;
  const props = { tone: tools(0, false), uid: "qr-first", current: () => allowed },
    screen = (p = props) => render(NativeQr, p);
  const button = (v, label) =>
    nodes(v, (n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0];
  const code = (v) =>
    nodes(v, (n) => n.type === "View" && n.props.accessibilityLabel === "Erstellter QR-Code");
  for (const width of [320, 390, 768])
    for (const light of [false, true]) {
      reset();
      dimensions({ width, height: 800, fontScale: 1.5 });
      theme(light);
      // No artificial second render: the first empty mount must schedule its own update.
      let view = renderUntilSettled(NativeQr, props);
      assert(button(view, "QR-Code erstellen").props.disabled);
      field(view, "Text oder Link für den QR-Code", "Grüße 🌍");
      view = screen();
      assert(!button(view, "QR-Code erstellen").props.disabled);
      press(view, "QR-Code erstellen");
      view = screen();
      assert.equal(code(view).length, 1);
      assert(nodes(view, (n) => n.type === "Path" && typeof n.props.d === "string").length > 0);
      assert(text(view).includes("Keine automatische Übertragung"));
      const stale = button(view, "QR-Code erstellen").props.onPress;
      field(view, "Text oder Link für den QR-Code", "neuer Text");
      stale();
      view = screen();
      assert.equal(code(view).length, 0);
      press(view, "QR-Code erstellen");
      view = screen();
      assert.equal(code(view).length, 1);
      allowed = false;
      assert.equal(screen(), null);
      allowed = true;
      view = renderUntilSettled(NativeQr, { ...props, uid: "qr-second" });
      assert.equal(code(view).length, 0);
      assert(button(view, "QR-Code erstellen").props.disabled);
      view = renderUntilSettled(NativeQr, { ...props, uid: "qr-third" });
      assert(button(view, "QR-Code erstellen").props.disabled);
      assert.equal(code(view).length, 0, "empty owner switch also settles");
    }
  const qr = qrExportMask(nativeQrMatrix("Alo"));
  const calls = [];
  let active = true;
  const exportResult = { width: 512, height: 512, format: "png" };
  let reply = exportResult;
  const bridge = {
    armImage: async (token) => {
      calls.push(["arm", token]);
      return true;
    },
    exportQrImage: async (...args) => {
      calls.push(["export", ...args]);
      return reply;
    },
    disarmImage: async (token) => {
      calls.push(["disarm", token]);
    },
  };
  const args = { bridge, token: "test-token", result: qr, current: () => active };
  assert.equal(await exportQrDocument(args), "saved");
  assert.deepEqual(calls, [
    ["arm", args.token],
    ["export", args.token, qr.size, qr.mask],
    ["disarm", args.token],
  ]);
  calls.length = 0;
  reply = null;
  assert.equal(await exportQrDocument(args), "cancelled");
  reply = { ...exportResult, width: 500 };
  assert.equal(await exportQrDocument(args), "failed");
  calls.length = 0;
  assert.equal(
    await exportQrDocument({ ...args, result: { ...qr, mask: "1" + qr.mask.slice(1) } }),
    "failed",
  );
  assert.deepEqual(calls, []);
  const revoked = {
    ...bridge,
    armImage: async () => {
      active = false;
      return true;
    },
  };
  assert.equal(await exportQrDocument({ ...args, bridge: revoked }), "failed");
  assert.deepEqual(calls, [["disarm", args.token]]);
  reset();
  dimensions({ width: 390, height: 800, fontScale: 1 });
  theme(false);
  console.log(
    "QR: exact Web matrix and actual ZXing round-trip including 1200 bytes and Unicode without TextEncoder; native SVG, stale edit/owner and both themes tested",
  );
};
