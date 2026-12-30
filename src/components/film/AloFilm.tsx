import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import * as Film from "@radix-ui/react-dialog";
import { ALO_FILM } from "@/lib/alo-film";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { Scene } from "./scenes";
import "./film.css";

/**
 * The film of the very first start. It is drawn live, so it is sharp on every screen and needs no
 * download. With less motion nothing moves or continues by itself; one leafs through it instead.
 */
export function AloFilm({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const [index, setIndex] = useState(0);
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still] = useState(prefersReducedMotion);
  const title = useRef<HTMLHeadingElement>(null);
  const last = index === ALO_FILM.length - 1;
  const go = (next: number) => {
    setPaused(false);
    setIndex(Math.min(ALO_FILM.length - 1, Math.max(0, next)));
  };

  return (
    <Film.Root open onOpenChange={(open) => !open && onDone()}>
      <Film.Portal>
        <Film.Content
          className="alo-film"
          data-paused={paused || undefined}
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") go(index + 1);
            if (event.key === "ArrowLeft") go(index - 1);
          }}
        >
          <Film.Title ref={title} tabIndex={-1} className="sr-only">
            Alo in einer halben Minute
          </Film.Title>
          <Film.Description className="sr-only">
            Ein kurzer Film. Du kannst ihn anhalten, blättern oder überspringen.
          </Film.Description>

          {/* The part before stays below while the next one opens over it. */}
          {ALO_FILM.map(
            (part, place) =>
              (place === index || place === index - 1) && (
                <section
                  key={`${round}-${part.id}`}
                  className="alo-film-part"
                  style={{ "--hue": part.hue } as React.CSSProperties}
                  aria-hidden={place !== index || undefined}
                >
                  <div className="alo-film-words">
                    <h2>
                      {part.title.split(" ").map((word, at) => (
                        <span key={at} style={{ "--word": at } as React.CSSProperties}>
                          {word}{" "}
                        </span>
                      ))}
                    </h2>
                    <p>{part.text}</p>
                  </div>
                  <Scene id={part.scene} hue={part.hue} />
                </section>
              ),
          )}

          <header>
            <div
              className="alo-film-way"
              role="img"
              aria-label={`Teil ${index + 1} von ${ALO_FILM.length}`}
            >
              {ALO_FILM.map((part, place) => (
                <span key={part.id} data-done={place < index || undefined}>
                  {place === index && (
                    <i
                      key={`${round}-${index}`}
                      style={{ "--seconds": `${part.seconds}s` } as React.CSSProperties}
                      onAnimationEnd={() => !still && !last && setIndex(index + 1)}
                    />
                  )}
                </span>
              ))}
            </div>
            {!last && (
              <button type="button" className="alo-film-skip" onClick={onDone}>
                Überspringen
              </button>
            )}
          </header>
          <p className="sr-only" aria-live="polite">
            {ALO_FILM[index].title}. {ALO_FILM[index].text}
          </p>

          <footer>
            {last ? (
              <>
                <button
                  type="button"
                  aria-label="Noch einmal ansehen"
                  onClick={() => {
                    setRound(round + 1);
                    go(0);
                  }}
                >
                  <RotateCcw aria-hidden="true" />
                </button>
                <button type="button" className="alo-film-start" onClick={onDone}>
                  {doneLabel}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="Zurück"
                  disabled={!index}
                  onClick={() => go(index - 1)}
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
                {!still && (
                  <button
                    type="button"
                    aria-label={paused ? "Weiterspielen" : "Anhalten"}
                    onClick={() => setPaused(!paused)}
                  >
                    {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
                  </button>
                )}
                <button type="button" aria-label="Weiter" onClick={() => go(index + 1)}>
                  <ChevronRight aria-hidden="true" />
                </button>
              </>
            )}
          </footer>
        </Film.Content>
      </Film.Portal>
    </Film.Root>
  );
}
