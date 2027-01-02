const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const zxing = require("@zxing/library");
const cache = {};
function load(name) {
  if (!name.startsWith("./")) return require(name);
  if (cache[name]) return cache[name];
  const api = {};
  const { code } = transformSync(fs.readFileSync(path.join(__dirname, name + ".js"), "utf8"), {
    plugins: ["@babel/plugin-transform-modules-commonjs"],
  });
  new Function("exports", "require", code)(api, load);
  return (cache[name] = api);
}
const { codeLuminance, decodeNativeCode, readNativeCodeImage } = load("./native-qr-scan");
const { nativeQrMatrix } = load("./native-qr");
function receipt(width, height, pixels) {
  return { width, height, luminance: Buffer.from(pixels).toString("base64") };
}
function qr(text) {
  const matrix = nativeQrMatrix(text),
    cells = matrix.getWidth(),
    scale = Math.floor(400 / cells);
  const size = cells * scale,
    pixels = new Uint8ClampedArray(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      pixels[y * size + x] = matrix.get(Math.floor(x / scale), Math.floor(y / scale)) ? 0 : 255;
  return receipt(size, size, pixels);
}
function matrixReceipt(matrix) {
  const scale = 8,
    margin = 4;
  const width = (matrix.getWidth() + margin * 2) * scale;
  const height = (matrix.getHeight() + margin * 2) * scale;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (let y = margin * scale; y < height - margin * scale; y++)
    for (let x = margin * scale; x < width - margin * scale; x++)
      if (matrix.get(Math.floor(x / scale) - margin, Math.floor(y / scale) - margin))
        pixels[y * width + x] = 0;
  return receipt(width, height, pixels);
}
function ean13() {
  const text = "4006381333931"; // standard valid EAN-13 synthetic test vector
  const L = [
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
  ];
  const invert = (s) => [...s].map((x) => (x === "0" ? "1" : "0")).join("");
  const left = [...text.slice(1, 7)]
    .map((digit, i) => {
      const pattern = L[Number(digit)];
      return "LGLLGG"[i] === "L" ? pattern : [...invert(pattern)].reverse().join("");
    })
    .join("");
  const right = [...text.slice(7)].map((digit) => invert(L[Number(digit)])).join("");
  const bits = "0000000000" + "101" + left + "01010" + right + "101" + "0000000000";
  const width = bits.length * 4,
    height = 144;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 10; y < height - 10; y++)
    for (let x = 0; x < width; x++)
      pixels[y * width + x] = bits[Math.floor(x / 4)] === "1" ? 0 : 255;
  return receipt(width, height, pixels);
}
function rotate(r) {
  const { width, height, pixels } = codeLuminance(r);
  const out = new Uint8ClampedArray(pixels.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) out[x * height + height - 1 - y] = pixels[y * width + x];
  return receipt(height, width, out);
}

async function componentProbe(sample, expected) {
  let slots = [],
    cursor = 0,
    pending = [],
    uid = "synthetic-one";
  let token = 0;
  const copies = [],
    bridgeCalls = [];
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { value: initial };
      return [
        slots[i].value,
        (value) => {
          slots[i].value = typeof value === "function" ? value(slots[i].value) : value;
        },
      ];
    },
    useRef(current) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current };
      return slots[i];
    },
    useEffect(effect, deps) {
      const i = cursor++,
        old = slots[i];
      if (!old || deps?.some((part, j) => !Object.is(part, old.deps?.[j])))
        pending.push(() => {
          old?.cleanup?.();
          slots[i] = { deps, cleanup: effect() };
        });
    },
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
  };
  react.default = react;
  react.__esModule = true;
  const rn = {
    NativeModules: {
      AloTextPicker: {
        copyMiraAnswer: async (value) => {
          copies.push(value);
          return true;
        },
      },
    },
  };
  const modules = {
    react,
    "react-native": rn,
    "react-native-svg": { __esModule: true, default: "Svg", Path: "Path", Rect: "Rect" },
    "expo-crypto": {
      randomUUID: () => "12345678-1234-4234-8234-" + String(++token).padStart(12, "0"),
    },
    "./Theme": { Text: "Text", TextInput: "TextInput", View: "View" },
    "./NativeToolPanels": { ToolButton: "ToolButton" },
    "./native-image-workshop-bridge": { nativeImageWorkshopBridge: () => null },
  };
  const { code } = transformSync(fs.readFileSync(path.join(__dirname, "NativeQr.js"), "utf8"), {
    plugins: ["@babel/plugin-transform-react-jsx", "@babel/plugin-transform-modules-commonjs"],
  });
  const api = {};
  new Function("exports", "require", code)(api, (name) => modules[name] ?? load(name));
  const bridge = {
    armImage: async (id) => {
      bridgeCalls.push(["arm", id]);
      return true;
    },
    pickCodeImage: async (id) => {
      bridgeCalls.push(["pick", id]);
      return sample;
    },
    disarmImage: async (id) => {
      bridgeCalls.push(["disarm", id]);
      return true;
    },
  };
  function render(selected = bridge) {
    cursor = 0;
    pending = [];
    const owner = uid;
    const tree = api.NativeQr({
      uid: owner,
      current: () => owner === uid,
      bridge: selected,
      tone: "#abc",
    });
    pending.forEach((fn) => fn());
    return tree;
  }
  function flatten(tree) {
    return Array.isArray(tree)
      ? tree.flatMap(flatten)
      : tree && typeof tree === "object"
        ? [tree, ...flatten(tree.children)]
        : [];
  }
  const action = (tree, label) =>
    flatten(tree).find((el) => el.type === "ToolButton" && el.props.label === label);
  render(); // real readyScope effect
  let tree = render();
  const scan = action(tree, "Code aus einem Bild lesen");
  assert(scan && !scan.props.disabled);
  await scan.props.onPress();
  tree = render();
  assert(JSON.stringify(tree).includes("Das steht im Code"));
  assert(JSON.stringify(tree).includes(expected));
  assert.equal(copies.length, 0);
  assert.deepEqual(
    bridgeCalls.map((x) => x[0]),
    ["arm", "pick", "disarm"],
  );
  await action(tree, "Kopieren").props.onPress();
  assert.deepEqual(copies, [expected]);
  action(render(), "Ergebnis verwerfen").props.onPress();
  assert(!JSON.stringify(render()).includes(expected));

  let finish;
  bridge.pickCodeImage = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const old = action(render(), "Code aus einem Bild lesen").props.onPress();
  await Promise.resolve();
  uid = "synthetic-two";
  render();
  finish(sample);
  await old;
  assert(!JSON.stringify(render()).includes(expected));
  assert.equal(copies.length, 1);
  // No physical chooser is available in the isolated emulator.
  render(null);
  tree = render(null);
  assert(action(tree, "Code aus einem Bild lesen").props.disabled);
  assert(JSON.stringify(tree).includes("Bildimport auf diesem Gerät nicht verfügbar."));
  for (const slot of slots) slot?.cleanup?.();
}
(async () => {
  const text = "Alo – Grüße 🌍 https://example.invalid";
  const sample = qr(text);
  const previous = zxing.ZXingStringEncoding.customDecoder;
  const decoder = global.TextDecoder,
    encoder = global.TextEncoder;
  try {
    global.TextDecoder = undefined;
    global.TextEncoder = undefined;
    assert.deepEqual(decodeNativeCode(sample), { text, format: "QR-Code" });
    assert.deepEqual(decodeNativeCode(qr("äöü漢字")), { text: "äöü漢字", format: "QR-Code" });
  } finally {
    global.TextDecoder = decoder;
    global.TextEncoder = encoder;
  }
  assert.equal(zxing.ZXingStringEncoding.customDecoder, previous);
  assert.deepEqual(decodeNativeCode(ean13()), { text: "4006381333931", format: "EAN-13" });
  assert.deepEqual(decodeNativeCode(rotate(ean13())), { text: "4006381333931", format: "EAN-13" });
  for (const [Writer, type, format] of [
    [zxing.DataMatrixWriter, zxing.BarcodeFormat.DATA_MATRIX, "Data Matrix"],
    [zxing.AztecCodeWriter, zxing.BarcodeFormat.AZTEC, "Aztec"],
  ]) {
    const matrix = new Writer().encode("ALO123", type, 0, 0);
    assert.deepEqual(decodeNativeCode(matrixReceipt(matrix)), { text: "ALO123", format });
  }

  assert.equal(
    decodeNativeCode(receipt(128, 128, new Uint8ClampedArray(128 * 128).fill(255))),
    null,
  );
  for (const bad of [
    { ...sample, width: 1025 },
    { ...sample, height: 0 },
    { ...sample, width: 1.2 },
    { ...sample, luminance: sample.luminance.slice(1) },
    { ...sample, luminance: "!" + sample.luminance.slice(1) },
    { width: 1, height: 1, luminance: "AQ=A" },
    { width: 1, height: 1, luminance: "AR==" },
  ])
    assert.throws(() => codeLuminance(bad));
  const calls = [];
  const bridge = {
    armImage: async (token) => {
      calls.push(["arm", token]);
      return true;
    },
    pickCodeImage: async (token) => {
      calls.push(["pick", token]);
      return sample;
    },
    disarmImage: async (token) => {
      calls.push(["disarm", token]);
      return true;
    },
  };
  const token = "12345678-1234-4234-8234-123456789abc";
  let valid = true;
  const result = await readNativeCodeImage({ bridge, token, current: () => valid });
  assert.deepEqual(result, { status: "decoded", result: { text, format: "QR-Code" } });
  assert.deepEqual(
    calls.map((x) => x[0]),
    ["arm", "pick", "disarm"],
  );
  calls.length = 0;
  let finish;
  bridge.pickCodeImage = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const pending = readNativeCodeImage({ bridge, token, current: () => valid });
  await Promise.resolve();
  valid = false;
  finish(sample);
  assert.deepEqual(await pending, { status: "stale" });
  assert.deepEqual(
    calls.map((x) => x[0]),
    ["arm", "disarm"],
  );
  valid = true;
  bridge.pickCodeImage = async () => null;
  assert.equal(
    (await readNativeCodeImage({ bridge, token, current: () => true })).status,
    "cancelled",
  );
  await componentProbe(sample, text);
  console.log(
    "Pinned ZXing: actual QR Unicode without TextDecoder, EAN-13 both orientations, invalid buffers, explicit picker and stale lease passed",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
