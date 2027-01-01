export const pieceArt = {
  p: ["M24 7a6 6 0 0 1 4 10c0 6 2 9 6 12l2 5H12l2-5c4-3 6-6 6-12a6 6 0 0 1 4-10Z", "M18 29h12"],
  r: ["M11 8h7v7h4V8h4v7h4V8h7v12l-5 5v8H16v-8l-5-5Z", "M13 20h22M17 25h14"],
  n: [
    "M11 34c1-8 7-11 13-16l-6 1-3 4-5-3 5-9 5-3 1-4 5 4c8 1 12 7 12 15v11Z",
    "M22 13h.1M28 11c5 3 6 7 6 12",
  ],
  b: [
    "M24 5c4 3 11 9 11 15 0 4-3 7-6 8l5 6H14l5-6c-3-1-6-4-6-8 0-6 7-12 11-15Z",
    "M28 12l-7 9M19 28h10",
  ],
  q: [
    "M9 10l8 8 7-11 7 11 8-8-4 17-3 7H16l-3-7Z M9 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z M24 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z M39 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z",
    "M14 27h20",
  ],
  k: [
    "M24 14c-2-2-5-3-8-3-5 0-8 4-7 8 1 5 6 7 8 10l-1 5h16l-1-5c2-3 7-5 8-10 1-4-2-8-7-8-3 0-6 1-8 3Z M22 4h4v4h4v3h-4v3h-4v-3h-4V8h4Z",
    "M24 16v9M17 28h14",
  ],
};

const pieceValues = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
function evaluatePosition(chess, perspective) {
  let score = 0;
  const position = chess.board();
  for (let rank = 0; rank < 8; rank++)
    for (let file = 0; file < 8; file++) {
      const piece = position[rank][file];
      if (!piece) continue;
      let value = pieceValues[piece.type];
      const center = 7 - Math.abs(file * 2 - 7) - Math.abs(rank * 2 - 7);
      if (piece.type === "n" || piece.type === "b") value += center * 7;
      if (piece.type === "p") value += (piece.color === "w" ? 6 - rank : rank - 1) * 3;
      if (piece.color === perspective) score += value;
      else score -= value;
    }
  if (chess.isCheck()) score += chess.turn() === perspective ? -24 : 24;
  return score;
}
function orderedMoves(chess) {
  return chess
    .moves({ verbose: true })
    .sort(
      (a, b) =>
        Number(Boolean(b.captured)) - Number(Boolean(a.captured)) ||
        Number(Boolean(b.promotion)) - Number(Boolean(a.promotion)),
    );
}
function applyCandidate(chess, move) {
  return chess.move({
    from: move.from,
    to: move.to,
    ...(move.promotion ? { promotion: move.promotion } : {}),
  });
}
function search(chess, depth, perspective, alpha, beta, ply) {
  if (chess.isCheckmate()) return chess.turn() === perspective ? -100000 + ply : 100000 - ply;
  if (chess.isDraw() || chess.isStalemate()) return 0;
  if (depth <= 0) return evaluatePosition(chess, perspective);
  const maximizing = chess.turn() === perspective,
    moves = orderedMoves(chess);
  if (!moves.length) return chess.isCheck() ? (maximizing ? -100000 + ply : 100000 - ply) : 0;
  let best = maximizing ? -Infinity : Infinity;
  for (const candidate of moves) {
    if (!applyCandidate(chess, candidate)) continue;
    const value = search(chess, depth - 1, perspective, alpha, beta, ply + 1);
    chess.undo();
    if (maximizing) {
      if (value > best) best = value;
      if (best > alpha) alpha = best;
    } else {
      if (value < best) best = value;
      if (best < beta) beta = best;
    }
    if (beta <= alpha) break;
  }
  return Number.isFinite(best) ? best : evaluatePosition(chess, perspective);
}
export function* botCandidates(chess, botColor = chess.turn()) {
  if (chess.turn() !== botColor || chess.isGameOver()) return null;
  const moves = orderedMoves(chess);
  let best = null,
    bestScore = -Infinity;
  for (const candidate of moves) {
    yield;
    if (!applyCandidate(chess, candidate)) continue;
    const score = search(chess, 1, botColor, -Infinity, Infinity, 1);
    chess.undo();
    if (score > bestScore) {
      bestScore = score;
      best = {
        from: candidate.from,
        to: candidate.to,
        promotion: candidate.promotion || "q",
        san: candidate.san,
      };
    }
  }
  return best;
}

export const PRACTICE_PUZZLES = [
  {
    id: "queen-corner",
    title: "Dame in der Ecke",
    placement: "7k/5Q2/6K1/8/8/8/8/8",
    side: "w",
    hint: "Die Dame braucht Unterstützung vom eigenen König.",
  },
  {
    id: "rook-rank",
    title: "Turm auf der achten Reihe",
    placement: "7k/8/6K1/8/8/8/8/R7",
    side: "w",
    hint: "Der schwarze König darf nicht auf die siebte Reihe entkommen.",
  },
  {
    id: "black-queen",
    title: "Schwarz setzt matt",
    placement: "8/8/8/8/8/1k6/2q5/K7",
    side: "b",
    hint: "Der schwarze König deckt die Fluchtfelder auf der zweiten Reihe.",
  },
  {
    id: "rook-file",
    title: "Die offene Linie",
    placement: "k7/2K5/8/1R6/8/8/8/8",
    side: "w",
    hint: "Der eigene König kontrolliert bereits b7 und b8.",
  },
];
