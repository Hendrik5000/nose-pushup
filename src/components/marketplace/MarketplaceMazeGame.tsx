import { useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flag,
  Gem,
  Navigation,
  RotateCcw,
} from "lucide-react";
import type { MarketplaceMazeBlock } from "@/lib/marketplace-authoring";
import { inspectMazeRows, moveMaze, startMaze, type MazeDirection } from "@/lib/marketplace-maze";

const palette = {
  ocean: { panel: "#082333", accent: "#63e1f4", floor: "#113648" },
  space: { panel: "#16142c", accent: "#b0a2ff", floor: "#302850" },
  forest: { panel: "#10271c", accent: "#88e3aa", floor: "#244732" },
  sunset: { panel: "#301b23", accent: "#ffc08a", floor: "#55313b" },
  mono: { panel: "#161616", accent: "#ffffff", floor: "#303030" },
};
const controls = [
  { direction: "up", name: "Nach oben", Icon: ArrowUp },
  { direction: "left", name: "Nach links", Icon: ArrowLeft },
  { direction: "down", name: "Nach unten", Icon: ArrowDown },
  { direction: "right", name: "Nach rechts", Icon: ArrowRight },
] as const;
export function MarketplaceMazeGame({ block }: { block: MarketplaceMazeBlock }) {
  const [levelIndex, setLevelIndex] = useState(0);
  const level = block.levels[levelIndex];
  const maze = inspectMazeRows(level.rows);
  const [state, setState] = useState(() => startMaze(block.levels[0]));
  const theme = palette[block.theme];
  const last = levelIndex === block.levels.length - 1;
  const move = (direction: MazeDirection) =>
    setState((current) => moveMaze(level, current, direction));
  const reset = () => {
    setLevelIndex(0);
    setState(startMaze(block.levels[0]));
  };
  const next = () => {
    if (!state.won || last) return;
    setLevelIndex(levelIndex + 1);
    setState(startMaze(block.levels[levelIndex + 1]));
  };
  return (
    <section
      aria-label={block.title}
      className="space-y-2 rounded-3xl p-3 sm:space-y-4 sm:p-5"
      style={{ background: theme.panel, color: theme.accent }}
      tabIndex={0}
      onKeyDown={(event) => {
        const direction = {
          ArrowUp: "up",
          ArrowDown: "down",
          ArrowLeft: "left",
          ArrowRight: "right",
        }[event.key] as MazeDirection | undefined;
        if (direction && !event.altKey && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          move(direction);
        }
      }}
    >
      <header>
        <h2 className="text-xl font-semibold">{block.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{block.instructions}</p>
      </header>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          Level {levelIndex + 1}/{block.levels.length}: {level.name}
        </span>
        <span>{state.steps} Schritte</span>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <Gem aria-hidden="true" size={16} />{" "}
        <span>
          {state.collected.length} / {maze.coins.length} {block.collectible}
        </span>
      </div>
      <div
        className="mx-auto grid w-full gap-0.5 rounded-2xl p-2"
        role="img"
        aria-label={`Spielfeld, Spieler Reihe ${state.position.row + 1}, Spalte ${state.position.column + 1}`}
        style={{
          maxWidth: "clamp(160px, calc(100dvh - 460px), 360px)",
          gridTemplateColumns: `repeat(${maze.width},minmax(0,1fr))`,
          background: theme.panel,
        }}
      >
        {level.rows.flatMap((row, r) =>
          Array.from(row).map((cell, c) => {
            const player = state.position.row === r && state.position.column === c;
            const collected = state.collected.includes(`${r},${c}`);
            return (
              <div
                key={`${r},${c}`}
                className="relative grid aspect-square min-w-0 place-items-center rounded-md transition-colors motion-reduce:transition-none"
                style={{ background: cell === "#" ? "#101010" : theme.floor, color: theme.accent }}
                aria-hidden="true"
              >
                {player ? (
                  <span
                    className="grid h-4/5 w-4/5 place-items-center rounded-full"
                    style={{ background: theme.accent, color: theme.panel }}
                  >
                    <Navigation size="70%" strokeWidth={2.5} />
                  </span>
                ) : cell === "G" ? (
                  <Flag size="66%" />
                ) : cell === "C" && !collected ? (
                  <Gem size="64%" />
                ) : null}
              </div>
            );
          }),
        )}
      </div>
      <div className="mx-auto grid max-w-[204px] grid-cols-3 gap-2">
        {controls.map(({ direction, name, Icon }) => (
          <button
            type="button"
            key={direction}
            aria-label={name}
            disabled={state.won}
            onClick={() => move(direction)}
            className={`grid h-11 w-full place-items-center rounded-2xl transition active:scale-95 disabled:opacity-40 ${direction === "up" ? "col-start-2" : "row-start-2"}`}
            style={{ background: theme.floor, color: theme.accent }}
          >
            <Icon size={24} />
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="text-sm">
        {state.won && last ? "Alle Level geschafft!" : state.status}
      </p>
      {state.won && !last && (
        <button
          type="button"
          onClick={next}
          className="min-h-11 w-full rounded-full font-semibold"
          style={{ background: theme.accent, color: theme.panel }}
        >
          Nächstes Level
        </button>
      )}
      <button
        type="button"
        onClick={reset}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full font-semibold"
        style={{ background: theme.floor, color: theme.accent }}
      >
        <RotateCcw size={17} aria-hidden="true" />
        Neustart
      </button>
    </section>
  );
}
