import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { supabase } from "@/integrations/supabase/client";
import {
  asSecretDropClient,
  createSecretDrop,
  listSecretDrops,
  removeSecretDrop,
  validSecretDropTime,
  type DropDraft,
  type SecretDrop,
} from "@/lib/nexus-secret-drop";

type Props = {
  owner: string;
  peer: string;
  conversation: string;
  draftNotice: (text: string) => void;
  blocked: boolean;
};

export function NexusSecretDrop(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.owner) return null;
  return (
    <AccountSecretDrop
      key={JSON.stringify([props.owner, props.peer, props.conversation, epoch])}
      {...props}
      epoch={epoch}
    />
  );
}

function AccountSecretDrop({
  owner,
  peer,
  conversation,
  epoch,
  draftNotice,
  blocked,
}: Props & { epoch: number }) {
  const scope = JSON.stringify([owner, peer, conversation, epoch]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const mounted = useRef(false);
  const readSequence = useRef(0);
  const sending = useRef(false);
  const [open, setOpen] = useState(false);
  const [records, setRecords] = useState<SecretDrop[] | null>(null);
  const [failure, setFailure] = useState(false);
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [review, setReview] = useState<DropDraft | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const current = useCallback(
    () =>
      mounted.current &&
      getAloOwner() === owner &&
      getAloOwnerEpoch() === epoch &&
      scopeRef.current === scope,
    [owner, epoch, scope],
  );

  const refresh = useCallback(async () => {
    if (!current()) return;
    const seq = ++readSequence.current;
    const values = await listSecretDrops(
      asSecretDropClient(supabase),
      owner,
      peer,
      conversation,
      current,
    );
    if (!current() || readSequence.current !== seq) return;
    setRecords(values);
    setFailure(values === null);
  }, [owner, peer, conversation, current]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      readSequence.current += 1;
    };
  }, [scope]);
  useEffect(() => {
    if (!open) return;
    void refresh();
    const reconnect = () => {
      void refresh();
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("focus", reconnect);
    return () => {
      readSequence.current += 1;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, [open, refresh]);
  useEffect(() => {
    if (!open || !records) return;
    const soonest = Math.min(
      ...records.filter((row) => !row.released).map((row) => Date.parse(row.opensAt)),
    );
    if (!Number.isFinite(soonest)) return;
    // The local clock only triggers a re-read. Only the server can release the body.
    const delay = soonest - Date.now();
    const timer = setTimeout(
      () => {
        void refresh();
      },
      Math.min(3_600_000, delay > 0 ? Math.max(delay, 1000) : 30_000),
    );
    return () => clearTimeout(timer);
  }, [open, records, refresh]);

  if (getAloOwner() !== owner) return null;
  const opensAt = Date.parse(date);
  const prepare = () => {
    if (!current() || !body.trim() || !validSecretDropTime(opensAt, Date.now())) {
      setStatus("Wähle mindestens eine Minute und höchstens 366 Tage in der Zukunft.");
      return;
    }
    try {
      setReview({
        id: crypto.randomUUID(),
        body: body.trim(),
        opensAt: new Date(opensAt).toISOString(),
      });
      setStatus("");
    } catch {
      setStatus("Dieses Gerät kann keinen sicheren Entwurf anlegen.");
    }
  };
  const submit = async () => {
    if (!review || !current() || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const confirmed = await createSecretDrop(
        asSecretDropClient(supabase),
        owner,
        conversation,
        review,
        current,
      );
      if (!current()) return;
      if (confirmed) {
        setReview(null);
        setBody("");
        setDate("");
        setStatus("Secret Drop im Zweierchat gespeichert.");
      } else setStatus("Versand nicht bestätigt. Du kannst denselben Entwurf erneut versuchen.");
      await refresh();
    } finally {
      sending.current = false;
      if (current()) setBusy(false);
    }
  };
  const remove = async (id: string) => {
    if (!current() || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const confirmed = await removeSecretDrop(
        asSecretDropClient(supabase),
        owner,
        conversation,
        id,
        current,
      );
      if (!current()) return;
      setStatus(confirmed ? "Secret Drop entfernt." : "Entfernen wurde nicht bestätigt.");
      if (confirmed) setRemoveId(null);
      await refresh();
    } finally {
      sending.current = false;
      if (current()) setBusy(false);
    }
  };

  return (
    <details
      className="alo-fold"
      open={open}
      onToggle={(event) => {
        if (event.target !== event.currentTarget) return;
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) {
          readSequence.current += 1;
          setRecords(null);
        }
      }}
    >
      <summary>Secret Drop</summary>
      {open && (
        <div className="grid gap-3">
          <p>
            Nur für euch beide in diesem Chat. Der Server liefert die Nachricht erst ab der
            gewählten Uhrzeit. Keine Standortfreigabe und keine Ende-zu-Ende-Verschlüsselung.
          </p>
          <button type="button" onClick={() => void refresh()} disabled={busy}>
            Secret Drops aktualisieren
          </button>
          {failure ? (
            <p role="status">Secret Drops sind gerade nicht erreichbar.</p>
          ) : records === null ? (
            <p role="status">Secret Drops werden geladen …</p>
          ) : (
            <ul className="grid gap-2">
              {records.length === 0 && <li>Noch keine Secret Drops.</li>}
              {records.map((drop) => (
                <li key={drop.id} className="min-w-0 rounded-xl border border-border p-3">
                  <strong>{drop.senderId === owner ? "Von dir" : "Für dich"}</strong>
                  <p>
                    {drop.released ? "Geöffnet" : "Öffnet am"}{" "}
                    {new Date(drop.opensAt).toLocaleString("de-DE")}
                  </p>
                  {drop.released && <p className="whitespace-pre-wrap break-words">{drop.body}</p>}
                  {drop.senderId === owner && !drop.released && (
                    <button
                      type="button"
                      disabled={blocked || busy}
                      onClick={() => {
                        if (current())
                          draftNotice(
                            `🔒 Secret Drop · Öffnet am ${new Date(drop.opensAt).toLocaleString("de-DE")} · Chat-Info → Secret Drop`,
                          );
                      }}
                    >
                      Hinweis als Nachricht vorbereiten
                    </button>
                  )}
                  {drop.senderId === owner &&
                    (removeId === drop.id ? (
                      <>
                        <p>
                          Der Inhalt wird aus Alo entfernt. Bereits gelesene Nachrichten lassen sich
                          nicht zurückholen.
                        </p>
                        <button type="button" disabled={busy} onClick={() => void remove(drop.id)}>
                          Endgültig entfernen
                        </button>
                        <button type="button" disabled={busy} onClick={() => setRemoveId(null)}>
                          Abbrechen
                        </button>
                      </>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => setRemoveId(drop.id)}>
                        Entfernen
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          )}
          {review ? (
            <>
              <p>
                Deine Nachricht wird erst am {new Date(review.opensAt).toLocaleString("de-DE")} für
                diese Person freigegeben.
              </p>
              <p className="whitespace-pre-wrap break-words">{review.body}</p>
              <button type="button" disabled={busy} onClick={() => void submit()}>
                Secret Drop verbindlich senden
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setReview(null);
                  void refresh();
                }}
              >
                Zurück zum Entwurf
              </button>
            </>
          ) : (
            <>
              <label>
                Nachricht
                <textarea maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
              </label>
              <label>
                Öffnen ab
                <input
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!body.trim() || !validSecretDropTime(opensAt, Date.now())}
                onClick={prepare}
              >
                Secret Drop prüfen
              </button>
            </>
          )}
          {status && <p role="status">{status}</p>}
        </div>
      )}
    </details>
  );
}
