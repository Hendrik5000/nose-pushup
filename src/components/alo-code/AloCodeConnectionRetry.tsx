import { RefreshCw } from "lucide-react";
import { aloCodeSession, type AloCodeState } from "@/lib/alo-code/session";

export function AloCodeConnectionRetry({
  state,
  userId,
  disabled = false,
}: {
  state: AloCodeState;
  userId: string;
  disabled?: boolean;
}) {
  if (!state.accountRetry || state.connection) return null;
  return (
    <div className="space-y-2">
      <p role="status" className="code-hint">
        {state.accountRetry === "status"
          ? "Der GitHub-Kontozugang konnte gerade nicht geprüft werden."
          : "Der gespeicherte GitHub-Zugang konnte das Repository gerade nicht öffnen."}
      </p>
      <div className="work-buttons">
        <button
          type="button"
          disabled={state.busy !== null || disabled}
          onClick={() => void aloCodeSession.retrySavedConnection(userId)}
        >
          <RefreshCw aria-hidden="true" /> Gespeicherten Zugang erneut prüfen
        </button>
      </div>
      {disabled && (
        <p className="code-hint">Verbinde deine aktuelle Eingabe oder öffne den Chat zum Prüfen.</p>
      )}
    </div>
  );
}
