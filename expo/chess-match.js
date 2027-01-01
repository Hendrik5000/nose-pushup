import { Chess } from "chess.js";
import { botCandidates } from "./chess-web";
export const initialMatch = { mode: "local", color: "w", moves: [] };
export function replay(match, ply = match.moves.length) {
  const game = new Chess();
  for (const move of match.moves.slice(0, ply)) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move) || game.isGameOver())
      throw Error("Ungültige Partie");
    game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
  }
  return game;
}
export function validMatch(m) {
  if (
    !m ||
    !["local", "mira"].includes(m.mode) ||
    !["w", "b"].includes(m.color) ||
    !Array.isArray(m.moves) ||
    m.moves.length > 1200 ||
    !m.moves.every((x) => typeof x === "string")
  )
    return false;
  try {
    replay(m);
    return true;
  } catch {
    return false;
  }
}
export function takeBack(match) {
  const { mode, color, moves } = match;
  const count = mode === "local" ? 1 : 2;
  if (moves.length < count + (mode === "mira" && color === "b" ? 1 : 0)) return match;
  return { ...match, moves: moves.slice(0, -count) };
}
// Search on a private copy. Yield between root moves so pause and navigation can cancel.
export function think(match, done, fail) {
  let timer,
    active = true;
  function start() {
    try {
      const search = botCandidates(replay(match));
      function step() {
        if (!active) return;
        try {
          const result = search.next();
          if (result.done) {
            if (result.value) done(result.value);
            else fail();
            return;
          }
          timer = setTimeout(step, 0);
        } catch {
          fail();
        }
      }
      step();
    } catch {
      fail();
    }
  }
  timer = setTimeout(start, 140);
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
