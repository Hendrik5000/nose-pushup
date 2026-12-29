import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { usePageData } from "@/lib/page-data";
import { readPath, type RunSummary } from "@/lib/run-track";
import { RunReport } from "./RunReport";
import { runClock, runDay } from "./RunHistory";

async function readRunPath(id: string) {
  const { data, error } = await supabase.from("runs").select("path").eq("id", id).maybeSingle();
  if (error) throw error;
  return readPath(data?.path);
}

/** One run out of the list, with its route. */
export function RunDialog({
  run,
  onClose,
  onDeleted,
}: {
  run: RunSummary;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { data: path, failed, reload } = usePageData(run.id, () => readRunPath(run.id), "run-path");
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState(false);
  useEffect(() => setAsking(false), [run.id]);

  const remove = async () => {
    setDeleting(true);
    setProblem(false);
    try {
      const { error } = await supabase.from("runs").delete().eq("id", run.id);
      if (error) throw error;
      onDeleted();
    } catch {
      setProblem(true);
      setDeleting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="alo-dialog alo-run-dialog">
        <header>
          <DialogTitle>{runDay(run.created_at)}</DialogTitle>
          <DialogDescription>{runClock(run.created_at)}</DialogDescription>
        </header>
        <RunReport run={run} path={path ?? []} />
        {failed && (
          <LoadProblem onRetry={() => void reload()}>
            Die Strecke konnte nicht geladen werden.
          </LoadProblem>
        )}
        {!path && !failed && (
          <LoadWaiting onRetry={() => void reload()}>Strecke wird geladen …</LoadWaiting>
        )}
        {path && path.length < 2 && (
          <p className="alo-run-note">Zu diesem Lauf ist keine Strecke gespeichert.</p>
        )}
        {problem && (
          <p className="alo-run-note" role="alert">
            Der Lauf konnte nicht gelöscht werden. Prüfe deine Verbindung und versuche es erneut.
          </p>
        )}
        {asking ? (
          <div className="alo-run-delete" role="group" aria-label="Lauf löschen">
            <p>Diesen Lauf endgültig löschen?</p>
            <button type="button" data-danger="" disabled={deleting} onClick={() => void remove()}>
              {deleting ? "Wird gelöscht …" : "Löschen"}
            </button>
            <button type="button" disabled={deleting} onClick={() => setAsking(false)}>
              Behalten
            </button>
          </div>
        ) : (
          <button type="button" className="alo-run-more" onClick={() => setAsking(true)}>
            <Trash2 size={16} aria-hidden="true" /> Lauf löschen
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
