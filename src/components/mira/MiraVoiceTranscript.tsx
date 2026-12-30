import { useEffect, useLayoutEffect, useRef } from "react";
import { scrollMotion } from "@/lib/alo-motion";
import { splitSpokenText, type MiraVoiceTranscriptState } from "@/lib/mira-voice-transcript";

/** The conversation as text. It follows the voices until someone scrolls it themselves. */
export function MiraVoiceTranscript({
  lines,
  heard,
  said,
  thinking,
}: Omit<MiraVoiceTranscriptState, "beat"> & { thinking: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const follows = useRef(true);
  const shown = heard ? [...lines, { id: lines.length, from: "you" as const, text: heard }] : lines;
  const last = shown.at(-1);

  useEffect(() => {
    follows.current = true;
  }, [last?.id]);
  useLayoutEffect(() => {
    const view = box.current;
    if (!view || !follows.current) return;
    const line = view.lastElementChild as HTMLElement | null;
    const word = view.querySelector<HTMLElement>("mark");
    const top = word
      ? word.offsetTop - view.clientHeight / 2
      : last?.from === "mira" && line
        ? // Nobody says where the voice is: start at the beginning of the answer.
          line.offsetTop - 32
        : view.scrollHeight;
    view.scrollTo({ top, behavior: scrollMotion() });
  }, [last?.id, last?.from, heard, said, thinking]);

  const letGo = () => {
    follows.current = false;
  };
  return (
    <div
      ref={box}
      className="mira-voice-transcript"
      role="log"
      aria-label="Transkript"
      // Mira is heard already; a screen reader would talk over her.
      aria-live="off"
      tabIndex={0}
      onWheel={letGo}
      onTouchMove={letGo}
      onKeyDown={(event) => {
        if (/^(Arrow|Page|Home|End)/.test(event.key)) letGo();
      }}
    >
      {shown.map((line) => (
        <p
          key={line.id}
          data-from={line.from}
          data-now={line === last && !thinking ? "" : undefined}
        >
          <small>{line.from === "you" ? "Du" : "Mira"}</small>
          {line.from === "you" ? (
            <Words text={line.text} />
          ) : (
            <Spoken text={line.text} said={line === last ? said : null} />
          )}
        </p>
      ))}
      {thinking && (
        <p data-from="mira" data-now="">
          <small>Mira</small>
          <span className="mira-voice-dots">
            <span className="sr-only">denkt nach</span>
            <i />
            <i />
            <i />
          </span>
        </p>
      )}
    </div>
  );
}

/** Every new word arrives by itself; the ones before it stay where they are. */
function Words({ text }: { text: string }) {
  return (
    <span>
      {text.split(/\s+/).map((word, index) => (
        <span key={index} className="mira-voice-word">
          {word}{" "}
        </span>
      ))}
    </span>
  );
}

function Spoken({ text, said }: { text: string; said: number | null }) {
  const [before, now, after] = splitSpokenText(text, said);
  return (
    <span className="mira-voice-spoken">
      {before}
      {now && <mark>{now}</mark>}
      {after && <span data-later="">{after}</span>}
    </span>
  );
}
