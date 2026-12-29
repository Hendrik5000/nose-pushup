import {
  buildPhotoFen,
  isSquareAttacked,
  parsePlacement,
  type ChessPiece,
  type Side,
} from "./chess-photo-analysis";

export type PracticePuzzle = {
  id: string;
  title: string;
  placement: string;
  side: Side;
  hint: string;
};

/** Original, deliberately pawn-free mate-in-one exercises. No castling or en passant rights. */
export const PRACTICE_PUZZLES: readonly PracticePuzzle[] = [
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

const other = (side: Side): Side => (side === "w" ? "b" : "w");
export function pieceSide(piece: ChessPiece): Side | null {
  return piece === "" ? null : piece === piece.toUpperCase() ? "w" : "b";
}
export const squareName = (index: number) => "abcdefgh"[index % 8] + (8 - Math.floor(index / 8));

export function practiceBoard(puzzle: PracticePuzzle): ChessPiece[] {
  const board = parsePlacement(puzzle.placement);
  buildPhotoFen(board, puzzle.side);
  if (board.some((piece) => piece.toLowerCase() === "p"))
    throw Error("Diese Übung benötigt eine bauernfreie Stellung.");
  return board;
}

/** Legal moves for the authored pawn-free, no-castling practice positions only. */
export function practiceMove(
  board: readonly ChessPiece[],
  side: Side,
  from: number,
  to: number,
): ChessPiece[] | null {
  if (
    board.length !== 64 ||
    board.some((p) => p.toLowerCase() === "p") ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from > 63 ||
    to < 0 ||
    to > 63 ||
    from === to ||
    pieceSide(board[from]) !== side ||
    pieceSide(board[to]) === side ||
    board[to].toLowerCase() === "k"
  )
    return null;
  const piece = board[from].toLowerCase();
  const r = Math.floor(from / 8),
    c = from % 8;
  const dr = Math.floor(to / 8) - r,
    dc = (to % 8) - c;
  const ar = Math.abs(dr),
    ac = Math.abs(dc);
  const diagonal = ar === ac,
    straight = dr === 0 || dc === 0;
  if (piece === "n") {
    if (ar * ac !== 2) return null;
  } else if (piece === "k") {
    if (Math.max(ar, ac) !== 1) return null;
  } else {
    const allowed =
      (piece === "q" && (diagonal || straight)) ||
      (piece === "r" && straight) ||
      (piece === "b" && diagonal);
    if (!allowed) return null;
    const steps = Math.max(ar, ac);
    for (let i = 1; i < steps; i++) {
      if (board[(r + Math.sign(dr) * i) * 8 + c + Math.sign(dc) * i]) return null;
    }
  }
  const next = [...board];
  next[to] = next[from];
  next[from] = "";
  const king = next.indexOf(side === "w" ? "K" : "k");
  if (king < 0 || isSquareAttacked(next, king, other(side))) return null;
  return next;
}

type PracticeFailure = { kind: "illegal" | "not-mate" };
export type PracticeResult = PracticeFailure | { kind: "mate"; board: ChessPiece[] };
export function checkPracticeMove(
  puzzle: PracticePuzzle,
  from: number,
  to: number,
): PracticeResult {
  const next = practiceMove(practiceBoard(puzzle), puzzle.side, from, to);
  if (!next) return { kind: "illegal" };
  const defender = other(puzzle.side);
  const king = next.indexOf(defender === "w" ? "K" : "k");
  // Stalemate, an unanswered check, or a king with any legal escape is not checkmate.
  if (!isSquareAttacked(next, king, puzzle.side)) return { kind: "not-mate" };
  for (let origin = 0; origin < 64; origin++) {
    if (pieceSide(next[origin]) !== defender) continue;
    for (let target = 0; target < 64; target++) {
      if (practiceMove(next, defender, origin, target)) return { kind: "not-mate" };
    }
  }
  return { kind: "mate", board: next };
}

export function allPracticeSolutions(puzzle: PracticePuzzle): string[] {
  const result: string[] = [];
  const board = practiceBoard(puzzle);
  for (let from = 0; from < 64; from++) {
    if (pieceSide(board[from]) !== puzzle.side) continue;
    for (let to = 0; to < 64; to++) {
      if (checkPracticeMove(puzzle, from, to).kind === "mate")
        result.push(squareName(from) + squareName(to));
    }
  }
  return result;
}
