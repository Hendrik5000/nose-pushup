import { useEffect, useRef, useState } from "react";
import type { LocalMessage } from "../../lib/local-chat";

export function NexusMessageEditor({
  original,
  onSave,
  onClose,
}: {
  original: LocalMessage;
  onSave: (original: LocalMessage, text: string) => Promise<LocalMessage | null>;
  onClose: () => void;
}) {
  const [text, setText] = useState(original.content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const trigger = document.activeElement;
    inputRef.current?.focus();
    return () => {
      // The originating control may disappear when the conversation changes.
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <form
      aria-label="Nachricht bearbeiten"
      className="nx-editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text.trim() || text.trim() === original.content || busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError("");
        try {
          const saved = await onSave(original, text);
          if (!saved) {
            setError(
              "Nachricht nicht mehr verfügbar oder inzwischen geändert. Dein Text bleibt erhalten.",
            );
            return;
          }
          onClose();
        } catch {
          setError("Änderung nicht bestätigt. Dein Text bleibt erhalten.");
        } finally {
          busyRef.current = false;
          setBusy(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busyRef.current) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <strong>Nachricht bearbeiten</strong>
      <textarea
        ref={inputRef}
        aria-label="Bearbeiteter Nachrichtentext"
        rows={3}
        value={text}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
      />
      {error && <div role="alert">{error}</div>}
      <div>
        <button type="button" disabled={busy} onClick={onClose}>
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={busy || !text.trim() || text.trim() === original.content}
          className="nx-primary"
        >
          {busy ? "Speichern…" : "Speichern"}
        </button>
      </div>
    </form>
  );
}
