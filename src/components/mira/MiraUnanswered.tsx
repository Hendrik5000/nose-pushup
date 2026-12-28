import { RotateCcw } from "lucide-react";

/** Under a question that was stopped or interrupted. It stays in the chat until it is asked again. */
export function MiraUnanswered({
  filesMissing,
  onAskAgain,
}: {
  /** Files are never stored, so they have to be attached once more. */
  filesMissing: boolean;
  onAskAgain: () => void;
}) {
  return (
    <div className="mi-unanswered">
      <span>
        {filesMissing
          ? "Noch keine Antwort. Hänge die Dateien neu an, wenn Mira sie sehen soll."
          : "Noch keine Antwort."}
      </span>
      <button type="button" onClick={onAskAgain}>
        <RotateCcw aria-hidden="true" />
        Erneut fragen
      </button>
    </div>
  );
}
