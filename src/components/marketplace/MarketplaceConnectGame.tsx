import { useEffect, useState } from "react";
import type { MarketplaceConnectBlock } from "@/lib/marketplace-authoring";
import { chooseConnectMove, createConnectGame, playConnect } from "@/lib/marketplace-connect-game";
const themes = {
  ocean: ["#092b3c", "#62e1f4", "#ffd58c"],
  space: ["#211a3a", "#b6a4ff", "#ffb5d8"],
  forest: ["#142d21", "#80e3ac", "#ffd28c"],
  sunset: ["#321e28", "#ffba81", "#ff9dc3"],
  mono: ["#202020", "#ffffff", "#a0a0a0"],
} as const;
export function MarketplaceConnectGame({ block }: { block: MarketplaceConnectBlock }) {
  const [state, setState] = useState(() => createConnectGame(block.rows, block.columns));
  const [mode, setMode] = useState<"solo" | "local">("solo");
  const [panel, first, second] = themes[block.theme];
  const waiting = mode === "solo" && state.turn === 2 && !state.winner && !state.draw;
  const finished = !!state.winner || state.draw;
  const reset = () => setState(createConnectGame(block.rows, block.columns));
  useEffect(() => {
    if (!waiting) return;
    const timeout = window.setTimeout(() => {
      setState((current) => {
        if (current.turn !== 2) return current;
        const column = chooseConnectMove(current, block.target);
        return column === null ? current : playConnect(current, column, block.target);
      });
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [waiting, state, block.target]);
  const status = state.winner
    ? block.players[state.winner - 1] + " gewinnt!"
    : state.draw
      ? "Unentschieden"
      : waiting
        ? "Computer ist am Zug"
        : block.players[state.turn - 1] + " ist am Zug";
  return (
    <section
      aria-label={block.title}
      className="w-full min-w-0 rounded-3xl p-3 sm:p-5"
      style={{ background: panel }}
    >
      <h3 className="text-lg font-semibold">{block.title}</h3>
      <p className="text-sm break-words">{block.instructions}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(["solo", "local"] as const).map((next) => (
          <button
            key={next}
            type="button"
            aria-pressed={mode === next}
            onClick={() => {
              if (mode !== next) {
                setMode(next);
                reset();
              }
            }}
            className="min-h-11 rounded-full px-3 text-sm"
            style={{
              background: mode === next ? "#fff" : "#0004",
              color: mode === next ? "#111" : "#fff",
            }}
          >
            {next === "solo" ? "Gegen Computer" : "Zu zweit"}
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 font-semibold">
        {status}
      </p>
      <div
        className="mx-auto mt-3 w-full"
        style={{ maxWidth: Math.min(420, (400 * block.columns) / block.rows) }}
      >
        <div
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${block.columns}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: block.columns }, (_, column) => (
            <button
              type="button"
              key={column}
              aria-label={`Stein in Spalte ${column + 1}`}
              disabled={waiting || finished || !!state.board[0][column]}
              className="min-h-11 rounded-xl bg-black/30 font-bold disabled:opacity-40"
              onClick={() => setState((current) => playConnect(current, column, block.target))}
            >
              ↓
            </button>
          ))}
          {state.board.flatMap((row, r) =>
            row.map((cell, c) => (
              <div
                key={r + "-" + c}
                title={cell ? block.players[cell - 1] : "Frei"}
                aria-label={cell ? block.players[cell - 1] : "Frei"}
                className="grid aspect-square place-items-center rounded-lg"
                data-winning={state.winningCells?.includes(r + "-" + c) || undefined}
                style={{
                  background: state.winningCells?.includes(r + "-" + c) ? "#ffffff35" : "#0006",
                }}
              >
                <span
                  className="grid h-4/5 w-4/5 place-items-center rounded-full text-sm font-bold motion-safe:transition-colors"
                  style={{
                    background: cell === 1 ? first : cell === 2 ? second : "#0004",
                    color: "#111",
                  }}
                >
                  {cell === 1 ? "●" : cell === 2 ? "×" : ""}
                </span>
              </div>
            )),
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs">Ziel: {block.target} in einer Reihe.</p>
        <button
          className="min-h-11 rounded-full bg-white px-4 font-medium text-black"
          type="button"
          onClick={reset}
        >
          Neustart
        </button>
      </div>
    </section>
  );
}
