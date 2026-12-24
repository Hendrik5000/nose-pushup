import { useState } from "react";
import type { AloBody, AloRecord } from "@/lib/alo-store";
import { taskConflictFingerprint, taskVersionSummary } from "@/lib/alo-task-conflict";

function Version({ label, body, deleted }: { label: string; body: AloBody; deleted: boolean }) {
  const info = taskVersionSummary(body, deleted);
  return (
    <section className="min-w-0 space-y-1">
      <h4 className="text-xs font-medium text-muted-foreground">{label}</h4>
      <p className="font-medium break-words">{info.title}</p>
      <p className="text-xs text-muted-foreground">
        {info.state}
        {info.due ? ` · Fällig: ${info.due}` : ""}
      </p>
      {!deleted && (
        <details className="min-w-0">
          <summary className="cursor-pointer min-h-11 content-center text-xs">
            Vollständige Daten
          </summary>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all text-xs">
            {JSON.stringify(body, null, 2)}
          </pre>
        </details>
      )}
    </section>
  );
}

export function AloTaskConflict({
  record,
  onResolve,
}: {
  record: AloRecord;
  onResolve: (expected: string, choice: "local" | "remote") => boolean;
}) {
  const [status, setStatus] = useState("");
  const conflicted = record.conflict;
  const fingerprint = taskConflictFingerprint(record);
  if (!conflicted || fingerprint === null) return null;
  const local = taskVersionSummary(record.body, record.deleted);
  const remote = taskVersionSummary(conflicted.body, conflicted.deleted);
  const name = record.deleted ? remote.title : local.title;
  const choose = (choice: "local" | "remote") => {
    const description =
      choice === "local"
        ? "Lokale Version behalten? Die Cloud-Version wird beim nächsten Abgleich ersetzt."
        : "Cloud-Version übernehmen? Die abweichende lokale Version wird verworfen.";
    if (!window.confirm(description)) return;
    if (!onResolve(fingerprint, choice))
      setStatus("Nicht übernommen. Versionen oder Konto haben sich geändert.");
  };
  return (
    <details className="alo-card min-w-0 space-y-2">
      <summary className="cursor-pointer min-h-11 content-center break-words">
        Konflikt: {name}
      </summary>
      <p className="text-xs text-muted-foreground">
        Beide Versionen bleiben bis zu deiner Entscheidung erhalten. In der Aufgabenübersicht sind
        Bearbeitungen bis dahin gesperrt.
      </p>
      <div className="grid gap-3 min-w-0 sm:grid-cols-2">
        <Version label="Auf diesem Gerät" body={record.body} deleted={record.deleted} />
        <Version label="Cloud-Version" body={conflicted.body} deleted={conflicted.deleted} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="alo-btn min-h-11" onClick={() => choose("local")}>
          Lokale Version behalten
        </button>
        <button type="button" className="alo-btn min-h-11" onClick={() => choose("remote")}>
          Cloud-Version übernehmen
        </button>
      </div>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </details>
  );
}
