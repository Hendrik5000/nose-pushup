import { useState } from "react";
import {
  allPracticeSolutions,
  checkPracticeMove,
  pieceSide,
  practiceBoard,
  PRACTICE_PUZZLES,
  squareName,
} from "@/lib/chess-practice";
import type { ChessPiece } from "@/lib/chess-photo-analysis";

const figures: Record<ChessPiece, string> = {
  K: "♔",
  Q: "♕",
  R: "♖",
  B: "♗",
  N: "♘",
  P: "♙",
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
  "": "",
};
const figureNames: Record<string, string> = {
  k: "König",
  q: "Dame",
  r: "Turm",
  b: "Läufer",
  n: "Springer",
  p: "Bauer",
};
const description = (piece: ChessPiece) =>
  piece
    ? (pieceSide(piece) === "w" ? "Weiß " : "Schwarz ") + figureNames[piece.toLowerCase()]
    : "Leer";

export function ChessPractice() {
  const [open, setOpen] = useState(false);
  return (
    <details className="chess-practice" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Schachtraining · Matt in einem Zug</summary>
      {open && <PracticeSession />}
    </details>
  );
}

function PracticeSession() {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [solvedBoard, setSolvedBoard] = useState<ChessPiece[] | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const [solutions, setSolutions] = useState(false);
  const [feedback, setFeedback] = useState("");
  const puzzle = PRACTICE_PUZZLES[index];
  const board = solvedBoard ?? practiceBoard(puzzle);
  const reset = (next: number) => {
    setIndex(next);
    setSelected(null);
    setSolvedBoard(null);
    setFeedback("");
    setHint(false);
    setSolutions(false);
  };
  const select = (target: number) => {
    if (solvedBoard) return;
    if (pieceSide(board[target]) === puzzle.side) {
      setSelected(selected === target ? null : target);
      setFeedback("");
      return;
    }
    if (selected === null) {
      setFeedback("Wähle zuerst eine Figur deiner Farbe.");
      return;
    }
    const result = checkPracticeMove(puzzle, selected, target);
    if (result.kind === "mate") {
      setSolvedBoard(result.board);
      setCompleted((done) => (done.includes(puzzle.id) ? done : [...done, puzzle.id]));
      setFeedback("Schachmatt! Aufgabe gelöst.");
      setSelected(null);
    } else {
      setFeedback(
        result.kind === "illegal"
          ? "Dieser Zug ist nicht erlaubt. Versuche einen anderen."
          : "Der Zug ist legal, aber kein Matt. Versuche es erneut.",
      );
      setSelected(null);
    }
  };
  const visible = Array.from({ length: 64 }, (_, i) => (puzzle.side === "b" ? 63 - i : i));
  return (
    <div className="chess-practice-content">
      <div className="chess-practice-heading">
        <h3>{puzzle.title}</h3>
        <span>
          {completed.length}/{PRACTICE_PUZZLES.length} gelöst
        </span>
      </div>
      <p>
        Aufgabe {index + 1} von {PRACTICE_PUZZLES.length} ·{" "}
        {puzzle.side === "w" ? "Weiß" : "Schwarz"} am Zug. Setze in einem legalen Zug matt. Tippe
        erst auf die Figur, dann aufs Zielfeld.
      </p>
      <div className="chess-analysis-board" role="group" aria-label="Trainingsbrett">
        {visible.map((square) => (
          <button
            key={square}
            type="button"
            aria-label={squareName(square) + " " + description(board[square])}
            aria-pressed={selected === square}
            data-dark={((square % 8) + Math.floor(square / 8)) % 2 === 1}
            disabled={!!solvedBoard}
            onClick={() => select(square)}
          >
            {figures[board[square]]}
            <small>{squareName(square)}</small>
          </button>
        ))}
      </div>
      <p role="status">{feedback}</p>
      <div className="chess-analysis-actions">
        <button type="button" onClick={() => setHint(!hint)} aria-expanded={hint}>
          Hinweis
        </button>
        <button type="button" onClick={() => setSolutions(!solutions)} aria-expanded={solutions}>
          Lösungen
        </button>
        <button type="button" onClick={() => reset(index)}>
          Wiederholen
        </button>
      </div>
      {hint && <p>{puzzle.hint}</p>}
      {solutions && (
        <p>
          Mattzüge:{" "}
          {allPracticeSolutions(puzzle)
            .map((move) => move.slice(0, 2) + " → " + move.slice(2))
            .join(", ")}
        </p>
      )}
      <div className="chess-analysis-actions">
        <button type="button" disabled={index === 0} onClick={() => reset(index - 1)}>
          Vorherige Aufgabe
        </button>
        <button
          type="button"
          className="chess-analysis-primary"
          disabled={index === PRACTICE_PUZZLES.length - 1}
          onClick={() => reset(index + 1)}
        >
          Nächste Aufgabe
        </button>
      </div>
      {completed.length === PRACTICE_PUZZLES.length && <p role="status">Alle Aufgaben gelöst!</p>}
      <p>Lokale Übung. Keine KI-Anfrage, keine XP-Vergabe.</p>
    </div>
  );
}
