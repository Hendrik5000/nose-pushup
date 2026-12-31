import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { LineField } from "@/components/alo/AloLineField";
import { supabase } from "@/integrations/supabase/client";
import {
  asMiraMemorySupabase,
  deleteAllMiraMemoryRemote,
  deleteMiraMemoryNoteRemote,
  pushMiraMemoryNote,
  queueMiraMemoryDeletion,
  syncMiraMemoryNotes,
} from "@/lib/mira-memory-sync";
import {
  addMiraMemoryNote,
  editMiraMemoryNote,
  clearMiraMemory,
  isMiraMemoryEnabled,
  loadMiraMemoryNotes,
  MIRA_MEMORY_CHANGED,
  removeMiraMemoryNote,
  setMiraMemoryEnabled,
  type MiraMemoryNote,
} from "@/lib/mira-memory";

type MemoryProposal = { text: string; userId: string; epoch: number; revision: number };

export function MiraMemoryPanel({
  userId,
  proposal,
}: {
  userId?: string | null;
  proposal?: MemoryProposal | null;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!userId || getAloOwner() !== userId) return null;
  return (
    <AccountMemoryPanel
      key={userId + ":" + epoch}
      userId={userId}
      epoch={epoch}
      proposal={proposal}
    />
  );
}
function AccountMemoryPanel({
  userId,
  epoch,
  proposal,
}: {
  userId: string;
  epoch: number;
  proposal?: MemoryProposal | null;
}) {
  const noteInputId = useId();
  const [stateUserId, setStateUserId] = useState(userId);
  const [enabled, setEnabled] = useState(() => isMiraMemoryEnabled(userId));
  const [notes, setNotes] = useState<MiraMemoryNote[]>(() => loadMiraMemoryNotes(userId));
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<MiraMemoryNote | null>(null);
  const [message, setMessage] = useState("");
  const [clearConfirm, setClearConfirm] = useState(false);
  const currentUserReady =
    stateUserId === userId && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const generation = useRef(0);
  const handledProposal = useRef<number | null>(null);
  const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const cloudStatus = (work: Promise<boolean>, success: string, failure: string) => {
    const request = ++generation.current;
    void work
      .then((ok) => {
        if (current() && generation.current === request) setMessage(ok ? success : failure);
      })
      .catch(() => {
        if (current() && generation.current === request) setMessage(failure);
      });
  };
  const visibleEnabled = currentUserReady && enabled;
  const visibleNotes = currentUserReady ? notes : [];

  useEffect(() => {
    setEditing(null);
    setStateUserId(userId);
    setEnabled(isMiraMemoryEnabled(userId));
    setNotes(loadMiraMemoryNotes(userId));
    setDraft("");
    setMessage("");
    const refreshNotes = (event: Event) => {
      if (
        (event as CustomEvent).detail !== userId ||
        getAloOwner() !== userId ||
        getAloOwnerEpoch() !== epoch
      )
        return;
      setEnabled(isMiraMemoryEnabled(userId));
      setNotes(loadMiraMemoryNotes(userId));
    };
    window.addEventListener(MIRA_MEMORY_CHANGED, refreshNotes);
    return () => window.removeEventListener(MIRA_MEMORY_CHANGED, refreshNotes);
  }, [userId, epoch]);

  useEffect(() => {
    if (
      !proposal ||
      proposal.userId !== userId ||
      proposal.epoch !== epoch ||
      handledProposal.current === proposal.revision ||
      !visibleEnabled ||
      getAloOwner() !== userId ||
      getAloOwnerEpoch() !== epoch
    )
      return;
    handledProposal.current = proposal.revision;
    if (draft.trim() || editing) {
      setMessage("Bitte schließe zuerst deine offene Notiz ab.");
      return;
    }
    const text = proposal.text.trim();
    setDraft(text.slice(0, 280));
    setMessage(
      text.length > 280
        ? "Prüfe den gekürzten Text und wähle Merken."
        : "Prüfe den Text und wähle Merken.",
    );
  }, [proposal, userId, epoch, visibleEnabled, draft, editing]);

  const refresh = () => setNotes(loadMiraMemoryNotes(userId));

  return (
    <div className="mira-memory-panel min-w-0 space-y-3 rounded-2xl border border-border bg-card/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Kontext-Gedächtnis</div>
          <p className="text-[11px] text-muted-foreground">
            Auf diesem Gerät gespeichert; bei Anmeldung und erneuter Verbindung mit dem Konto
            abgeglichen, wenn die Cloud-Tabelle aktiv ist. Wird nur mitgeschickt, wenn aktiv und
            Notizen vorhanden sind — in der Mira-App und in Nexus.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!current()) return;
            generation.current += 1;
            const next = !visibleEnabled;
            try {
              setMiraMemoryEnabled(next, userId);
              setEnabled(next);
              setMessage("");
              if (next)
                cloudStatus(
                  syncMiraMemoryNotes(userId, asMiraMemorySupabase(supabase)).then(
                    (result) => result.status === "synced",
                  ),
                  "Gedächtnis mit Konto abgeglichen.",
                  "Gedächtnis lokal aktiviert; Kontoabgleich nicht bestätigt.",
                );
            } catch {
              setMessage("Gedächtniseinstellung konnte nicht gespeichert werden.");
            }
          }}
          aria-pressed={visibleEnabled}
          className={`min-h-11 min-w-11 shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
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
                  if (!current() || !visibleEnabled) return;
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
                      cloudStatus(
                        pushMiraMemoryNote(
                          updated,
                          userId,
                          asMiraMemorySupabase(supabase),
                          editing.text,
                        ),
                        "Notiz im Konto aktualisiert.",
                        "Lokal aktualisiert. Kontoänderung nicht bestätigt; möglicherweise wurde die Notiz anderswo geändert.",
                      );
                    } catch {
                      setMessage("Änderung konnte nicht gespeichert werden.");
                    }
                    return;
                  }
                  try {
                    const added = addMiraMemoryNote(draft, userId);
                    if (added) {
                      setDraft("");
                      setMessage("Lokal gespeichert.");
                      refresh();
                      cloudStatus(
                        pushMiraMemoryNote(added, userId, asMiraMemorySupabase(supabase)),
                        "Im Konto gespeichert.",
                        "Lokal gespeichert; Kontoabgleich nicht bestätigt.",
                      );
                    } else if (draft.trim()) {
                      setMessage("Diese Notiz ist bereits gespeichert.");
                    }
                  } catch {
                    setMessage("Notiz konnte nicht gespeichert werden.");
                  }
                }}
                className="min-h-11 min-w-11 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {editing ? "Speichern" : "Merken"}
              </button>
            </div>
          </div>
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
                    if (!current()) return;
                    if (editing?.id === n.id) {
                      setEditing(null);
                      setDraft("");
                    }
                    try {
                      if (!queueMiraMemoryDeletion(userId, [n.id]))
                        throw Error("Löschwarteschlange");
                      removeMiraMemoryNote(n.id, userId);
                    } catch {
                      setMessage("Notiz konnte nicht entfernt werden.");
                      return;
                    }
                    refresh();
                    setMessage("Lokal entfernt.");
                    cloudStatus(
                      deleteMiraMemoryNoteRemote(
                        n.id,
                        userId,
                        asMiraMemorySupabase(supabase),
                        true,
                      ),
                      "Notiz im Konto entfernt.",
                      "Lokal entfernt; Cloud-Löschung wird beim nächsten Abgleich erneut versucht.",
                    );
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {currentUserReady && (
        <>
          {clearConfirm && (
            <p className="text-xs text-muted-foreground" role="status">
              Damit werden alle Erinnerungen im Konto und auf diesem Gerät gelöscht, auch wenn der
              Cloud-Abgleich erst später möglich ist.
            </p>
          )}
          <button
            type="button"
            className="min-h-11 rounded-lg px-2 text-xs text-muted-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            onClick={() => {
              if (!current()) return;
              if (!clearConfirm) {
                setClearConfirm(true);
                return;
              }
              setEditing(null);
              setDraft("");
              try {
                if (
                  !queueMiraMemoryDeletion(
                    userId,
                    loadMiraMemoryNotes(userId).map((n) => n.id),
                    true,
                  )
                )
                  throw Error("Löschwarteschlange");
                clearMiraMemory(userId);
              } catch {
                setMessage("Gedächtnis konnte nicht geleert werden.");
                return;
              }
              setMessage("Lokales Gedächtnis geleert.");
              cloudStatus(
                deleteAllMiraMemoryRemote(userId, asMiraMemorySupabase(supabase), true),
                "Gedächtnis im Konto geleert.",
                "Lokal geleert; Cloud-Löschung wird beim nächsten Abgleich erneut versucht.",
              );
              setEnabled(false);
              setClearConfirm(false);
              refresh();
            }}
          >
            {clearConfirm ? "Ja, Gedächtnis leeren" : "Gedächtnis leeren"}
          </button>
          {clearConfirm && (
            <button
              type="button"
              className="min-h-11 px-2 text-xs"
              onClick={() => setClearConfirm(false)}
            >
              Abbrechen
            </button>
          )}
        </>
      )}
      {message && (
        <p aria-live="polite" role="status" className="min-h-5 text-xs text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
