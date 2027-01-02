const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("@babel/core");
const cache = {};
let calls = [],
  error = "",
  light = false,
  width = 390,
  alive = true,
  fail = false;
const react = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: () => [
    error,
    (value) => {
      error = value;
    },
  ],
};
const rn = {
  useWindowDimensions: () => ({ width }),
  Linking: {
    openURL: async (url) => {
      calls.push(url);
      if (fail) throw Error("synthetic blocked link");
    },
  },
};
function load(name) {
  if (name === "react") return react;
  if (name === "react-native") return rn;
  if (name === "./Theme")
    return { Text: "Text", View: "View", Pressable: "Pressable", useTheme: () => ({ light }) };
  if (name === "react-native-svg")
    return { __esModule: true, default: "Svg", Path: "Path", Rect: "Rect", Circle: "Circle" };
  if (name === "lucide-react-native/icons/gamepad-2") return "Icon";
  if (cache[name]) return cache[name];
  const base = name.replace(/\.(ts|js)$/, "");
  const file = [".js", ".ts"].map((ext) => path.join(__dirname, base + ext)).find(fs.existsSync);
  assert(file, name);
  const out = {};
  const code = transformSync(fs.readFileSync(file, "utf8"), {
    filename: file,
    plugins: [
      ["@babel/plugin-transform-typescript", { isTSX: true }],
      "@babel/plugin-transform-react-jsx",
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  new Function("exports", "require", code)(out, load);
  return (cache[name] = out);
}
function nodes(node, filter) {
  if (Array.isArray(node)) return node.flatMap((n) => nodes(n, filter));
  if (!node || typeof node !== "object") return [];
  return [...(filter(node) ? [node] : []), ...nodes(node.children, filter)];
}
async function run() {
  const { NativeAxoBakeryLinks } = load("./NativeAxoBakeryLinks");
  const { AXO_BAKERY_LINKS } = load("./axo-bakery-links");
  const render = () => NativeAxoBakeryLinks({ current: () => alive });
  const expected = [
    "https://www.roblox.com/share?code=72f0d876d56f68439dd92f934be245af&type=ExperienceDetails&stamp=1798625444537",
    "https://www.tiktok.com/@axo.bakery",
    "https://www.youtube.com/channel/UCmETUnxUnlkEPsSD-W1qkrA",
  ];
  assert.deepEqual(
    AXO_BAKERY_LINKS.map((link) => link.href),
    expected,
  );
  const buttons = (tree) => nodes(tree, (n) => n.props?.accessibilityRole === "link");
  for (const w of [320, 390, 1280]) {
    width = w;
    for (light of [false, true]) {
      const t = render();
      assert.equal(buttons(t).length, 3);
      assert(JSON.stringify(t).includes("@axoworldstudios"));
    }
  }
  assert.equal(calls.length, 0, "render never opens external apps");
  for (const button of buttons(render())) button.props.onPress();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, expected);
  alive = false;
  buttons(render())[0].props.onPress();
  assert.equal(calls.length, 3);
  alive = true;
  fail = true;
  buttons(render())[0].props.onPress();
  await new Promise((resolve) => setImmediate(resolve));
  assert(JSON.stringify(render()).includes("Der externe Link konnte nicht geöffnet werden."));
  console.log(
    "Axo: three exact external links, 320/390/1280 both themes, no auto-open/stale redirects, error state",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
