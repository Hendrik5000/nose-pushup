import { useEffect, useRef, useState } from "react";
import type {
  MarketplaceGameTheme,
  MarketplaceMemoryBlock,
  MarketplaceReflexBlock,
} from "@/lib/marketplace-authoring";

const THEMES: Record<MarketplaceGameTheme, { panel: string; accent: string; muted: string }> = {
  ocean: { panel: "#082333", accent: "#63e1f4", muted: "#174154" },
  space: { panel: "#16142c", accent: "#b0a2ff", muted: "#302850" },
  forest: { panel: "#10271c", accent: "#88e3aa", muted: "#244732" },
  sunset: { panel: "#301b23", accent: "#ffc08a", muted: "#55313b" },
  mono: { panel: "#161616", accent: "#ffffff", muted: "#303030" },
};

function shuffle<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function buildDeck(pairs: readonly string[]) {
  return shuffle(
    pairs.flatMap((label, pair) => [
      { label, pair, id: pair * 2 },
      { label, pair, id: pair * 2 + 1 },
    ]),
  );
}

export function MarketplaceMemoryGame({ block }: { block: MarketplaceMemoryBlock }) {
  const theme = THEMES[block.theme];
  const [deck, setDeck] = useState(() => buildDeck(block.pairs));
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState("Decke zwei Karten auf.");
  const locked = useRef(false);
  const first = useRef<number | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timeout.current !== null) clearTimeout(timeout.current);
    },
    [],
  );
  const reset = () => {
    if (timeout.current !== null) clearTimeout(timeout.current);
    timeout.current = null;
    first.current = null;
    locked.current = false;
    setDeck(buildDeck(block.pairs));
    setOpen([]);
    setMatched([]);
    setMoves(0);
    setStatus("Decke zwei Karten auf.");
  };
  const turn = (index: number) => {
    if (locked.current || matched.includes(index) || first.current === index) return;
    if (first.current === null) {
      first.current = index;
      setOpen([index]);
      setStatus("Wähle die zweite Karte.");
      return;
    }
    const previous = first.current;
    first.current = null;
    locked.current = true;
    setOpen([previous, index]);
    setMoves((value) => value + 1);
    if (deck[previous].pair === deck[index].pair) {
      setMatched((value) => [...value, previous, index]);
      setStatus("Paar gefunden!");
      setOpen([]);
      locked.current = false;
    } else {
      setStatus("Kein Paar. Merke dir die Motive.");
      timeout.current = setTimeout(() => {
        setOpen([]);
        locked.current = false;
        timeout.current = null;
      }, 850);
    }
  };
  const finished = matched.length === deck.length;
  return (
    <section
      aria-label={block.title}
      className="space-y-4 rounded-3xl p-4 sm:p-6"
      style={{ background: theme.panel, color: theme.accent }}
    >
      <header>
        <h2 className="text-xl font-semibold">{block.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{block.instructions}</p>
      </header>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          {matched.length / 2} / {block.pairs.length} Paare
        </span>
        <span>{moves} Züge</span>
      </div>
      <div
        role="progressbar"
        aria-label="Gefundene Paare"
        aria-valuemin={0}
        aria-valuemax={block.pairs.length}
        aria-valuenow={matched.length / 2}
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full transition-[width] motion-reduce:transition-none"
          style={{ width: `${(matched.length / deck.length) * 100}%`, background: theme.accent }}
        />
      </div>
      <div
        className="mx-auto grid w-full gap-2"
        style={{
          maxWidth: 440,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 96px), 1fr))",
        }}
      >
        {deck.map((card, index) => {
          const found = matched.includes(index);
          const visible = found || open.includes(index);
          return (
            <button
              key={card.id}
              type="button"
              aria-label={`Karte ${index + 1}${visible ? ": " + card.label : ", verdeckt"}${found ? ", gefunden" : ""}`}
              aria-pressed={visible}
              disabled={found || open.length === 2 || open.includes(index)}
              onClick={() => turn(index)}
              className="min-h-16 min-w-0 break-words rounded-2xl px-2 py-3 text-sm font-bold leading-tight transition motion-reduce:transition-none active:scale-95 disabled:opacity-90"
              style={{
                minHeight: 72,
                overflowWrap: "anywhere",
                background: visible ? theme.accent : theme.muted,
                color: visible ? theme.panel : theme.accent,
              }}
            >
              {visible ? card.label : "?"}
            </button>
          );
        })}
      </div>
      <p role="status" aria-live="polite" className="text-sm">
        {finished ? `Geschafft! Alle Paare in ${moves} Zügen.` : status}
      </p>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 w-full rounded-full px-4 font-semibold"
        style={{ background: theme.accent, color: theme.panel }}
      >
        Neues Spiel
      </button>
    </section>
  );
}

export function MarketplaceReflexGame({ block }: { block: MarketplaceReflexBlock }) {
  const theme = THEMES[block.theme],
    count = block.size * block.size;
  const [remaining, setRemaining] = useState(block.seconds);
  const [target, setTarget] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [phase, setPhase] = useState<"ready" | "running" | "done">("ready");
  const deadline = useRef(0);
  const active = useRef(false);
  const currentTarget = useRef(0);
  function chooseTarget(previous: number) {
    const next = (previous + 1 + Math.floor(Math.random() * (count - 1))) % count;
    currentTarget.current = next;
    setTarget(next);
  }
  const start = () => {
    setHits(0);
    setMisses(0);
    setRemaining(block.seconds);
    chooseTarget(currentTarget.current);
    deadline.current = performance.now() + block.seconds * 1000;
    active.current = true;
    setPhase("running");
  };
  useEffect(() => {
    if (phase !== "running") return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        active.current = false;
        setPhase("done");
      }
    }, 100);
    return () => clearInterval(timer);
  }, [phase]);
  const tap = (index: number) => {
    if (!active.current || performance.now() >= deadline.current) return;
    if (index === currentTarget.current) {
      setHits((x) => x + 1);
      chooseTarget(index);
    } else setMisses((x) => x + 1);
  };
  return (
    <section
      aria-label={block.title}
      className="space-y-4 rounded-3xl p-4 sm:p-6"
      style={{ background: theme.panel, color: theme.accent }}
    >
      <header>
        <h2 className="text-xl font-semibold">{block.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{block.instructions}</p>
      </header>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-xs">Zeit</p>
          <p role="timer" className="text-2xl font-semibold tabular-nums">
            {remaining}s
          </p>
        </div>
        <div>
          <p className="text-xs">Treffer</p>
          <p className="text-2xl font-semibold tabular-nums">{hits}</p>
        </div>
        <div>
          <p className="text-xs">Fehler</p>
          <p className="text-2xl font-semibold tabular-nums">{misses}</p>
        </div>
      </div>
      <div
        className="mx-auto grid w-full gap-2"
        style={{ maxWidth: 380, gridTemplateColumns: `repeat(${block.size}, minmax(0,1fr))` }}
      >
        {Array.from({ length: count }, (_, index) => {
          const lit = phase === "running" && index === target;
          return (
            <button
              type="button"
              key={index}
              aria-label={lit ? `${block.target}, Feld ${index + 1}` : `Feld ${index + 1}`}
              disabled={phase !== "running"}
              onClick={() => tap(index)}
              className="aspect-square min-h-11 min-w-0 break-words rounded-2xl p-1 text-xs font-bold transition-colors motion-reduce:transition-none active:scale-95"
              style={{
                background: lit ? theme.accent : theme.muted,
                color: lit ? theme.panel : theme.accent,
              }}
            >
              {lit ? block.target : "·"}
            </button>
          );
        })}
      </div>
      <p role="status" className="text-sm" aria-live="polite">
        {phase === "done"
          ? `Runde beendet: ${hits} Treffer, ${misses} Fehler.`
          : phase === "ready"
            ? "Bereit? Triff das leuchtende Ziel."
            : "Triff das Ziel!"}
      </p>
      <button
        type="button"
        onClick={start}
        className="min-h-11 w-full rounded-full px-4 font-semibold"
        style={{ background: theme.accent, color: theme.panel }}
      >
        {phase === "running"
          ? "Neu starten"
          : phase === "done"
            ? "Noch eine Runde"
            : "Spiel starten"}
      </button>
    </section>
  );
}
