const assert = require("node:assert/strict"),
  fs = require("fs"),
  { Chess } = require("chess.js"),
  babel = require("@babel/core");
function moduleFrom(file) {
  const output = {};
  const { code } = babel.transformFileSync(file, {
    plugins: ["@babel/plugin-transform-modules-commonjs"],
  });
  new Function("exports", "require", code)(output, (name) =>
    name === "chess.js" ? require(name) : web,
  );
  return output;
}
const web = moduleFrom("./chess-web.js");
const { think, replay, takeBack, validMatch, initialMatch } = moduleFrom("./chess-match.js");
const html = "../private-game-preview/chess.html";
let original;
if (fs.existsSync(html)) {
  const src = fs.readFileSync(html, "utf8");
  original = new Function(
    src.slice(src.indexOf("const pieceValues="), src.indexOf("window.AloChessBot")) +
      ";return chooseBotMove;",
  )();
}
const match = { ...initialMatch, mode: "mira", moves: ["e2e4", "e7e5", "g1f3"] };
assert(validMatch(match));
assert(!validMatch({ ...match, moves: ["a1h8"] }));
assert(!validMatch({ ...match, moves: ["e2e4", "e2e4"] }));
assert.deepEqual(takeBack({ ...match, color: "b" }).moves, ["e2e4"]);
assert.deepEqual(takeBack({ ...match, mode: "local" }).moves, ["e2e4", "e7e5"]);
assert.equal(replay(match, 1).history().join(), "e4");
const mate = replay({ ...match, moves: ["f2f3", "e7e5", "g2g4", "d8h4"] });
assert(mate.isCheckmate());
assert.equal(web.botCandidates(mate).next().value, null);
assert.equal(web.PRACTICE_PUZZLES.length, 4);
for (const p of web.PRACTICE_PUZZLES) {
  const g = new Chess(p.placement + " " + p.side + " - - 0 1");
  assert(
    g.moves().some((s) => s.endsWith("#")),
    p.title,
  );
}
async function run() {
  let fired = false;
  const cancel = think(
    match,
    () => (fired = true),
    () => (fired = true),
  );
  cancel();
  for (const moves of [[], ["e2e4"], match.moves, ["f2f3", "e7e5", "g2g4"]]) {
    const position = { ...match, moves };
    const choice = await new Promise((ok, no) => think(position, ok, no));
    if (original) assert.deepEqual(choice, original(replay(position)));
    assert(replay(position).move(choice));
    if (moves.includes("g2g4")) assert.equal(choice.san, "Qh4#");
  }
  assert.equal(fired, false);
  console.log(
    "Chess replay, undo, cancellation, puzzles, mate, bot" +
      (original ? " and web equivalence" : "") +
      " passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
