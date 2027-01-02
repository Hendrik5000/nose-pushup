const fs = require("node:fs");
const assert = require("node:assert/strict");
const babel = require("@babel/core");
const jsx = require("@babel/plugin-transform-react-jsx");
const cjs = require("@babel/plugin-transform-modules-commonjs");
const games = [
  ["chess", "Schach"],
  ["kupferkern", "Kupferkern"],
  ["grid-defense", "Grid Defense"],
  ["neon-starfighter", "Neon Starfighter"],
].map(([game, title]) => ({
  game,
  title,
  description: "Beschreibung",
  inputs: ["touch"],
}));
let cursor = 0,
  state = [],
  count = 0;
const createElement = (type, props, ...children) => ({
  type,
  props: props || {},
  children,
});
const react = {
  createElement,
  Fragment: "Fragment",
  useState(init) {
    const i = cursor++;
    if (!(i in state)) state[i] = init;
    return [state[i], (v) => (state[i] = v)];
  },
};
const opts = {
  ready: true,
  value: { showHints: true, reduceMenuMotion: false },
};
const mock = {
  react,
  "react-native": { Alert: {}, useWindowDimensions: () => ({ width: 390 }) },
  "./Theme": {
    View: "View",
    Text: "Text",
    Pressable: "Pressable",
    LinearGradient: "Gradient",
  },
  "./MarketArt": { GameCover: "GameCover" },
  "./NativeAxoBakeryLinks": { NativeAxoBakeryLinks: "NativeAxoBakeryLinks" },
  "./MarketBlocks": {
    useLocal: () => [{ favorites: [], lastPlayed: {} }, () => count++, true],
    Action: "Action",
  },
  "./NativeGameSettings": { GameMenu: "GameMenu", useGameOptions: () => opts },
  "./ChessBoard": { Board: "Board" },
  "./Kupferkern": { Kupferkern: "Kupferkern" },
  "./GridDefense": { GridDefense: "GridDefense" },
  "./NeonStarfighter": { NeonStarfighter: "NeonStarfighter" },
  "./games": { games },
  "./game-shelf": {
    gameShelf: (x) => x,
    shelves: { all: "Alle" },
    filterGamesByInput: (x) => x,
    gameInputLabel: (x) => x,
    GAME_INPUT_OPTIONS: [],
  },
};
const compiled = babel.transformSync(fs.readFileSync(__dirname + "/GameShelf.js", "utf8"), {
  plugins: [jsx, cjs],
  babelrc: false,
  configFile: false,
}).code;
const ex = {};
new Function("require", "exports", compiled)((name) => mock[name] ?? "Icon", ex);
function nodes(node, p) {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((x) => nodes(x, p));
  if (typeof node !== "object") return [];
  return [...(p(node) ? [node] : []), ...nodes(node.children, p)];
}
const types = ["Board", "Kupferkern", "GridDefense", "NeonStarfighter"];
for (let i = 0; i < games.length; i++) {
  state = [];
  cursor = 0;
  let alive = false;
  const current = () => alive;
  const render = () => {
    cursor = 0;
    return ex.GameShelf({ uid: "u", current });
  };
  const card = () => nodes(render(), (n) => n.props.accessibilityLabel === games[i].title)[0];
  const before = count;
  const links = nodes(render(), (n) => n.type === "NativeAxoBakeryLinks");
  assert.equal(links.length, 1);
  assert.equal(links[0].props.current, current);
  card().props.onPress();
  assert.equal(count, before);
  assert(card());
  alive = true;
  card().props.onPress();
  assert.equal(count, before + 1);
  const session = nodes(
    render(),
    (n) => typeof n.type === "function" && n.props.game === games[i].game,
  )[0];
  assert(session);
  const child = session.type(session.props);
  assert.equal(child.type, types[i]);
  assert.equal(child.props.current, current);
}
console.log("4/4 actual GameShelf route interactions, no stale owner writes");
