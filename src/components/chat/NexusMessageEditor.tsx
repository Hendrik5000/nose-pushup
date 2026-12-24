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
      className="space-y-2 bg-secondary/30 px-3 py-2 text-sm"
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
      <div className="font-medium">Nachricht bearbeiten</div>
      <textarea
        ref={inputRef}
        aria-label="Bearbeiteter Nachrichtentext"
        className="w-full resize-y rounded-xl bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2"
        rows={3}
        value={text}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
      />
      {error && <div role="alert">{error}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="rounded-full px-3 py-2" disabled={busy} onClick={onClose}>
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={busy || !text.trim() || text.trim() === original.content}
          className="rounded-full bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Speichern…" : "Speichern"}
        </button>
      </div>
    </form>
  );
}
