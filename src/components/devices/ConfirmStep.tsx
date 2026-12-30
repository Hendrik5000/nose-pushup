import { useEffect, useRef } from "react";

/** Asks once more at the same place. The cursor goes to the way out, never to the yes. */
export function ConfirmStep({
  open,
  ask,
  question,
  yes,
  busy,
  onAsk,
  onYes,
  onNo,
}: {
  open: boolean;
  ask?: string;
  question: string;
  yes: string;
  busy?: boolean;
  onAsk?: () => void;
  onYes: () => void;
  onNo: () => void;
}) {
  const no = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (open) no.current?.focus({ preventScroll: true });
    else if (was.current) first.current?.focus({ preventScroll: true });
    was.current = open;
  }, [open]);
  if (!open)
    return ask ? (
      <button ref={first} type="button" className="device-danger" disabled={busy} onClick={onAsk}>
        {ask}
      </button>
    ) : null;
  return (
    <div className="device-confirm" role="group" aria-label={question}>
      <p>{question}</p>
      <button type="button" data-yes disabled={busy} onClick={onYes}>
        {yes}
      </button>
      <button ref={no} type="button" onClick={onNo}>
        Abbrechen
      </button>
    </div>
  );
}
