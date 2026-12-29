import { useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner, type AloRecord } from "@/lib/alo-store";
import {
  changeKnowledgeLink,
  clearUnavailableKnowledgeLinks,
  knowledgeCandidates,
  knowledgeLinks,
  MAX_KNOWLEDGE_LINKS,
  readKnowledgeIds,
} from "@/lib/alo-knowledge-links";
export function KnowledgeLinks({
  userId,
  source,
  rows,
  onJump,
}: {
  userId: string;
  source: AloRecord;
  rows: AloRecord[];
  onJump: (id: string) => void;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  if (getAloOwner() !== userId || source.conflict) return null;
  const links = knowledgeLinks(rows, source.id);
  const selectedIds = readKnowledgeIds(source.body.relatedCaptureIds);
  const candidates = knowledgeCandidates(rows, source.id).filter(
    (row) => !selectedIds.includes(row.id),
  );
  const commit = (id: string, add: boolean) => {
    try {
      changeKnowledgeLink(userId, epoch, source.id, id, add);
      setSelected("");
      setStatus(add ? "Verknüpfung gespeichert." : "Verknüpfung entfernt.");
    } catch {
      setStatus("Verknüpfung nicht geändert.");
    }
  };
  return (
    <details className="mt-2 border-t border-border pt-2">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
        Wissensverknüpfungen · {links.outgoing.length + links.incoming.length}
      </summary>
      <p className="text-xs text-muted-foreground">
        Verbinde vorhandene Notizen, Links und Dokumente. Nur Verweise werden gespeichert, keine
        Inhalte kopiert.
      </p>
      {links.outgoing.length > 0 && (
        <ul className="mt-2 divide-y divide-border">
          {links.outgoing.map((target) => (
            <li key={target.id} className="flex items-center justify-between gap-2">
              <button
                type="button"
                className="min-h-11 min-w-0 break-words text-left text-sm"
                onClick={() => onJump(target.id)}
              >
                {String(target.body.title ?? "Ohne Titel")}
              </button>
              <button
                type="button"
                className="min-h-11 shrink-0 text-xs text-muted-foreground"
                onClick={() => commit(target.id, false)}
              >
                Trennen
              </button>
            </li>
          ))}
        </ul>
      )}
      {links.incoming.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-medium">Verweist hierher</p>
          {links.incoming.map((target) => (
            <button
              type="button"
              className="block min-h-11 break-words text-left text-sm"
              key={target.id}
              onClick={() => onJump(target.id)}
            >
              {String(target.body.title ?? "Ohne Titel")}
            </button>
          ))}
        </div>
      )}
      {links.missing > 0 && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground">
            {links.missing} Verweise sind derzeit nicht verfügbar.
          </p>
          <button
            type="button"
            className="min-h-11 text-xs text-muted-foreground"
            onClick={() => {
              try {
                clearUnavailableKnowledgeLinks(userId, epoch, source.id);
                setStatus("Gelöschte Verweise bereinigt; Konflikte bleiben erhalten.");
              } catch {
                setStatus("Bereinigung nicht gespeichert.");
              }
            }}
          >
            Gelöschte Verweise bereinigen
          </button>
        </div>
      )}
      {candidates.length > 0 && selectedIds.length < MAX_KNOWLEDGE_LINKS && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs">
            Inhalt verknüpfen
            <select
              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Auswählen</option>
              {candidates.map((target) => (
                <option key={target.id} value={target.id}>
                  {String(target.body.title ?? "Ohne Titel")}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!selected}
            className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
            onClick={() => commit(selected, true)}
          >
            Verknüpfen
          </button>
        </div>
      )}
      {status && (
        <p role="status" className="mt-2 text-xs">
          {status}
        </p>
      )}
    </details>
  );
}
