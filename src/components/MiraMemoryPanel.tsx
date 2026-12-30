import { useEffect, useId, useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import { supabase } from "@/integrations/supabase/client";
import {
  asMiraMemorySupabase,
  deleteAllMiraMemoryRemote,
  deleteMiraMemoryNoteRemote,
  pushMiraMemoryNote,
} from "@/lib/mira-memory-sync";
import {
  addMiraMemoryNote,
  editMiraMemoryNote,
  clearMiraMemory,
  isMiraMemoryEnabled,
  loadMiraMemoryNotes,
  removeMiraMemoryNote,
  setMiraMemoryEnabled,
  type MiraMemoryNote,
} from "@/lib/mira-memory";

export function MiraMemoryPanel({ userId }: { userId?: string | null }) {
  const noteInputId = useId();
  const [stateUserId, setStateUserId] = useState(userId);
  const [enabled, setEnabled] = useState(() => isMiraMemoryEnabled(userId));
  const [notes, setNotes] = useState<MiraMemoryNote[]>(() => loadMiraMemoryNotes(userId));
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<MiraMemoryNote | null>(null);
  const [message, setMessage] = useState("");
  const currentUserReady = stateUserId === userId;
  const visibleEnabled = currentUserReady && enabled;
  const visibleNotes = currentUserReady ? notes : [];

  useEffect(() => {
    setEditing(null);
    setStateUserId(userId);
    setEnabled(isMiraMemoryEnabled(userId));
    setNotes(loadMiraMemoryNotes(userId));
    setDraft("");
    setMessage("");
  }, [userId]);

  const refresh = () => setNotes(loadMiraMemoryNotes(userId));

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Kontext-Gedächtnis</div>
          <p className="text-[11px] text-muted-foreground">
            Auf diesem Gerät gespeichert, einmal pro Anmeldung geräteübergreifend synchronisiert,
            wenn die Cloud-Tabelle aktiv ist. Wird nur mitgeschickt, wenn aktiv und Notizen
            vorhanden sind — in der Mira-App und in Nexus.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !visibleEnabled;
            setMiraMemoryEnabled(next, userId);
            setEnabled(next);
          }}
          className={`min-h-11 min-w-11 rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
            visibleEnabled
              ? "bg-primary text-primary-foreground"
              : "border border-border text-muted-foreground"
          }`}
        >
          {visibleEnabled ? "An" : "Aus"}
        </button>
      </div>

      {visibleEnabled && (
        <>
          <div className="space-y-1">
            <label htmlFor={noteInputId} className="sr-only">
              Neue Gedächtnisnotiz
            </label>
            {editing && (
              <button
                type="button"
                className="min-h-11"
                onClick={() => {
                  setEditing(null);
                  setDraft("");
                  setMessage("");
                }}
              >
                Bearbeiten abbrechen
              </button>
            )}
            <div className="flex gap-2">
              <LineField
                id={noteInputId}
                maxLength={280}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setMessage("");
                }}
                placeholder="z. B. Ich schreibe ein Buch über …"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              <button
                type="button"
                onClick={() => {
                  if (editing) {
                    try {
                      const updated = editMiraMemoryNote(editing, draft, userId);
                      if (!updated) {
                        setMessage(
                          "Prüfe, ob die Notiz leer, doppelt oder inzwischen geändert ist.",
                        );
                        return;
                      }
                      setEditing(null);
                      setDraft("");
                      refresh();
                      setMessage("Lokal aktualisiert.");
                      void pushMiraMemoryNote(updated, userId, asMiraMemorySupabase(supabase));
                    } catch {
                      setMessage("Änderung konnte nicht gespeichert werden.");
                    }
                    return;
                  }
                  const added = addMiraMemoryNote(draft, userId);
                  if (added) {
                    setDraft("");
                    setMessage("");
                    refresh();
                    void pushMiraMemoryNote(added, userId, asMiraMemorySupabase(supabase));
                  } else if (draft.trim()) {
                    setMessage("Diese Notiz ist bereits gespeichert.");
                  }
                }}
                className="min-h-11 min-w-11 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {editing ? "Speichern" : "Merken"}
              </button>
            </div>
          </div>
          <p aria-live="polite" role="status" className="min-h-5 text-xs text-muted-foreground">
            {message}
          </p>
          <ul className="max-h-36 space-y-1.5 overflow-y-auto">
            {visibleNotes.length === 0 && (
              <li className="text-xs text-muted-foreground">Noch keine Notizen.</li>
            )}
            {visibleNotes.map((n) => (
              <li
                key={n.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-border/80 px-2 py-1.5 text-xs"
              >
                <button
                  type="button"
                  className="min-h-11 min-w-11 flex-1 text-left"
                  aria-label={`Notiz bearbeiten: ${n.text}`}
                  disabled={!!draft || !!editing}
                  onClick={() => {
                    setEditing(n);
                    setDraft(n.text);
                    setMessage("");
                    document.getElementById(noteInputId)?.focus();
                  }}
                >
                  {n.text} · Bearbeiten
                </button>
                <button
                  type="button"
                  className="min-h-11 min-w-11 shrink-0 rounded-lg text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  aria-label={`Notiz löschen: ${n.text}`}
                  onClick={() => {
                    if (editing?.id === n.id) {
                      setEditing(null);
                      setDraft("");
                    }
                    removeMiraMemoryNote(n.id, userId);
                    refresh();
                    void deleteMiraMemoryNoteRemote(n.id, userId, asMiraMemorySupabase(supabase));
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {visibleNotes.length > 0 && (
            <button
              type="button"
              className="min-h-11 rounded-lg px-2 text-xs text-muted-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => {
                setEditing(null);
                setDraft("");
                clearMiraMemory(userId);
                void deleteAllMiraMemoryRemote(userId, asMiraMemorySupabase(supabase));
                setEnabled(false);
                refresh();
              }}
            >
              Gedächtnis leeren
            </button>
          )}
        </>
      )}
    </div>
  );
}
