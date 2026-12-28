import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Check, CircleAlert, Copy, Paperclip, PenLine } from "lucide-react";
import { ContentActionButton } from "@/components/alo/ContentActionButton";
import type { MiraCopyResult } from "@/apps/mira/mira-copy";

const HOLD_MS = 420;
const MOVE_LIMIT = 10;

/**
 * One step of the conversation. The actions of older steps stay out of sight until
 * someone points at them, tabs to them or keeps a finger on the text.
 */
export function MiraTurn({
  kind,
  latest = false,
  revealing = false,
  wide = false,
  children,
}: {
  kind: "question" | "answer";
  latest?: boolean;
  /** The answer is still appearing; its cards and actions follow afterwards. */
  revealing?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const node = useRef<HTMLElement>(null);
  const press = useRef({ timer: 0, x: 0, y: 0 });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const current = press.current;
    return () => window.clearTimeout(current.timer);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !inside(node.current, event))
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const stop = () => window.clearTimeout(press.current.timer);
  return (
    <article
      ref={node}
      className="mi-turn"
      data-kind={kind}
      data-latest={latest || undefined}
      data-revealing={revealing || undefined}
      data-wide={wide || undefined}
      data-open={open || undefined}
      // Text selection stays the browser's own; holding only brings the actions up as well.
      onPointerDown={(event: PointerEvent) => {
        if (event.pointerType === "mouse" || !event.isPrimary) return;
        stop();
        press.current = {
          timer: window.setTimeout(() => setOpen(true), HOLD_MS),
          x: event.clientX,
          y: event.clientY,
        };
      }}
      onPointerMove={(event: PointerEvent) => {
        const { x, y } = press.current;
        if (Math.hypot(event.clientX - x, event.clientY - y) > MOVE_LIMIT) stop();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {children}
    </article>
  );
}

function inside(node: HTMLElement | null, event: Event) {
  return event.target instanceof Node && !!node?.contains(event.target);
}

type SentFile = { name: string; mime: string };

/** What the person asked, with the files that went along. */
export function MiraQuestion({
  text,
  attachments,
  copyStatus,
  onCopy,
  onEdit,
  children,
}: {
  text: string;
  attachments?: readonly SentFile[];
  copyStatus?: MiraCopyResult;
  onCopy?: () => void;
  onEdit?: () => void;
  /** Further quiet actions, e.g. Alo's own menu. */
  children?: ReactNode;
}) {
  const copied = copyStatus === "copied";
  const failed = copyStatus === "failed";
  return (
    <>
      <div className="mi-question">
        <p className="whitespace-pre-wrap">{text}</p>
        {attachments?.length ? (
          <ul className="mira-sent-attachments" aria-label="Gesendete Anhänge">
            {attachments.map((item, index) => (
              <li key={index} className="mi-file">
                <Paperclip aria-hidden="true" />
                <span>
                  {item.name} · {item.mime}
                </span>
              </li>
            ))}
            <li>
              Dateiinhalte wurden nur für diese Anfrage übertragen und nicht im Verlauf gespeichert.
            </li>
          </ul>
        ) : null}
      </div>
      {onCopy ? (
        <div className="mi-quiet" role="group" aria-label="Aktionen für deine Frage">
          <ContentActionButton
            iconOnly
            icon={copied ? Check : failed ? CircleAlert : Copy}
            iconClassName={failed ? "text-destructive" : undefined}
            label={copied ? "Kopiert" : failed ? "Kopieren fehlgeschlagen" : "Frage kopieren"}
            onClick={onCopy}
          />
          {onEdit && (
            <ContentActionButton
              iconOnly
              icon={PenLine}
              label="Frage ins Eingabefeld übernehmen"
              onClick={onEdit}
            />
          )}
          {children}
          <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {copied ? "Frage kopiert." : failed ? "Kopieren fehlgeschlagen." : ""}
          </span>
        </div>
      ) : (
        // The same space while the question is still on its way, so nothing jumps later.
        <div className="mi-quiet" aria-hidden="true" />
      )}
    </>
  );
}
