import { Download, FileText, Folder } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { COMPUTER_LIMITS } from "@/lib/mira-computer/runtime";
import {
  getMiraComputerSnapshot,
  readMiraComputerFile,
  subscribeMiraComputer,
} from "@/lib/mira-computer/session";

export function MiraComputerDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const snapshot = useSyncExternalStore(
    subscribeMiraComputer,
    () => getMiraComputerSnapshot(userId),
    () => null,
  );
  const [selected, setSelected] = useState("");
  const file = snapshot?.entries.find((entry) => entry.path === selected && entry.kind === "file");
  let content = "";
  if (file && snapshot) {
    try {
      content = readMiraComputerFile(userId, snapshot, file.path);
    } catch {
      content = "";
    }
  }

  const download = () => {
    if (!snapshot || !file) return;
    let text: string;
    try {
      text = readMiraComputerFile(userId, snapshot, file.path);
    } catch {
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    const name = file.path.split("/").at(-1) ?? "mira";
    anchor.href = url;
    anchor.download = name.endsWith(".txt") ? name : name + ".txt";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-24px)] max-w-2xl overflow-y-auto rounded-xl">
        <DialogTitle>Miras Arbeitscomputer</DialogTitle>
        <DialogDescription>
          Eigener lokaler Text-Arbeitsbereich für einen Auftrag. Kein Betriebssystem, kein Zugriff
          auf deine Dateien. Ergebnisse gehen an das gewählte KI-Modell. Recherchiere zuerst: Nach
          Nutzung des Computers sind weitere Webzugriffe gesperrt. Beim Kontowechsel, Neuladen oder
          nächsten Auftrag wird er gelöscht.
        </DialogDescription>
        {!snapshot ? (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">
            Mira hat noch keinen Arbeitsauftrag im Computer.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <code>{snapshot.cwd}</code>
              <span className="text-muted-foreground">
                {snapshot.sealed ? "Auftrag beendet" : "Auftrag aktiv"} · {snapshot.calls}/
                {COMPUTER_LIMITS.calls} Befehle
              </span>
            </div>
            <div className="rounded-xl border p-3">
              <h3 className="mb-2 text-sm font-medium">Dateien</h3>
              {!snapshot.entries.length && (
                <p className="text-sm text-muted-foreground">Noch keine Dateien angelegt.</p>
              )}
              {snapshot.entries.map((entry) => (
                <div key={entry.path} className="flex min-w-0 items-center gap-2 py-1 text-sm">
                  {entry.kind === "directory" ? (
                    <>
                      <Folder className="size-4 shrink-0" aria-hidden="true" />
                      <span className="break-all">{entry.path}</span>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="flex min-w-0 items-center gap-2 rounded-md p-1 text-left hover:bg-accent"
                      aria-pressed={selected === entry.path}
                      onClick={() => setSelected(entry.path)}
                    >
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                      <span className="break-all">{entry.path}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
            {file && (
              <div className="min-w-0 rounded-xl border p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="break-all text-sm font-medium">{file.path}</h3>
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                    onClick={download}
                  >
                    <Download className="size-4" aria-hidden="true" /> Als Text speichern
                  </button>
                </div>
                <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all text-sm">
                  {content}
                </pre>
              </div>
            )}
            <div className="rounded-xl border p-3">
              <h3 className="mb-2 text-sm font-medium">Tatsächlich ausgeführte Befehle</h3>
              {!snapshot.events.length && (
                <p className="text-sm text-muted-foreground">Noch keine Befehle ausgeführt.</p>
              )}
              <ol className="space-y-1 text-sm">
                {snapshot.events.slice(-20).map((event, index) => (
                  <li key={index} className="break-all">
                    <span className="text-muted-foreground">
                      {event.ok ? "Erfolgreich" : "Abgelehnt"} ·{" "}
                    </span>
                    <code>
                      {event.operation} {event.path}
                    </code>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
