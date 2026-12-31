import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { supabase } from "@/integrations/supabase/client";
import {
  asBlindVoteClient,
  listBlindPolls,
  submitBlindVote,
  type BlindPoll,
  type VoteAction,
} from "@/lib/nexus-blind-vote";

type Props = {
  owner: string;
  conversation: string;
  draftNotice: (text: string) => void;
  blocked: boolean;
};
export function NexusBlindVote(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.owner) return null;
  return (
    <AccountBlindVote
      key={JSON.stringify([props.owner, props.conversation, epoch])}
      {...props}
      epoch={epoch}
    />
  );
}

function AccountBlindVote({
  owner,
  conversation,
  draftNotice,
  blocked,
  epoch,
}: Props & { epoch: number }) {
  const mounted = useRef(false);
  const sequence = useRef(0);
  const sending = useRef(false);
  const [open, setOpen] = useState(false);
  const [polls, setPolls] = useState<BlindPoll[] | null>(null);
  const [failure, setFailure] = useState(false);
  const [question, setQuestion] = useState("");
  const [review, setReview] = useState<VoteAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const current = useCallback(
    () => mounted.current && getAloOwner() === owner && getAloOwnerEpoch() === epoch,
    [owner, epoch],
  );
  const refresh = useCallback(async () => {
    if (!current()) return;
    const seq = ++sequence.current;
    const records = await listBlindPolls(asBlindVoteClient(supabase), {
      owner,
      conversation,
      current,
    });
    if (!current() || seq !== sequence.current) return;
    setPolls(records);
    setFailure(records === null);
  }, [owner, conversation, current]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    void refresh();
    const reconnect = () => void refresh();
    window.addEventListener("online", reconnect);
    window.addEventListener("focus", reconnect);
    return () => {
      sequence.current++;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, [open, refresh]);
  const prepare = () => {
    if (!current() || !question.trim()) return;
    try {
      setReview({ kind: "create", id: crypto.randomUUID(), question: question.trim() });
      setStatus("");
    } catch {
      setStatus("Auf diesem Gerät ist kein sicherer Entwurf möglich.");
    }
  };
  const submit = async () => {
    if (!review || !current() || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const confirmed = await submitBlindVote(
        asBlindVoteClient(supabase),
        { owner, conversation, current },
        review,
      );
      if (!current()) return;
      if (confirmed) {
        setStatus(
          review.kind === "create"
            ? "Abstimmung erstellt."
            : review.kind === "cast"
              ? "Deine Stimme wurde gespeichert."
              : "Abstimmung abgeschlossen.",
        );
        if (review.kind === "create") setQuestion("");
        setReview(null);
      } else setStatus("Aktion nicht bestätigt. Bitte aktualisieren oder erneut versuchen.");
      await refresh();
    } finally {
      sending.current = false;
      if (current()) setBusy(false);
    }
  };
  return (
    <details
      className="alo-fold"
      data-nexus-blind-vote
      open={open}
      onToggle={(e) => {
        if (e.currentTarget !== e.target) return;
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) {
          sequence.current++;
          setPolls(null);
          setReview(null);
        }
      }}
    >
      <summary>Blind Vote · online</summary>
      {open && (
        <div className="grid gap-3">
          <p>
            Für bestehende Gruppen ab drei Mitgliedern. Eingeloggte Mitglieder zum
            Erstellungszeitpunkt haben je eine Stimme. Ergebnisse erscheinen erst nach dem Abschluss
            und mindestens drei Stimmen; keine Namen oder Einzelstimmen in der App. Kleine Gruppen
            können aus dem Ergebnis Rückschlüsse ziehen. Kein Ende-zu-Ende-Schutz; nach Abschluss
            werden Einzelstimmen aus der aktiven Datenbank gelöscht.
          </p>
          <button type="button" disabled={busy} onClick={() => void refresh()}>
            Abstimmungen aktualisieren
          </button>
          {failure ? (
            <p role="status">Abstimmungen sind gerade nicht erreichbar.</p>
          ) : polls === null ? (
            <p role="status">Abstimmungen werden geladen …</p>
          ) : (
            <ul className="grid gap-2">
              {polls.length === 0 && <li>Noch keine Online-Abstimmungen.</li>}
              {polls.map((p) => (
                <li key={p.id} className="min-w-0 rounded-xl border border-border p-3 grid gap-2">
                  <strong className="break-words">{p.question}</strong>
                  {p.closed ? (
                    <p>
                      {p.yes !== null && p.no !== null
                        ? `Ja ${p.yes} · Nein ${p.no}`
                        : "Ergebnis bleibt privat: weniger als drei gültige Stimmen."}
                    </p>
                  ) : p.voted ? (
                    <p>Du hast abgestimmt. Das Ergebnis erscheint nach Abschluss.</p>
                  ) : p.expired ? (
                    <p>Abstimmungszeit abgelaufen.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {[true, false].map((choice) => (
                        <button
                          type="button"
                          key={String(choice)}
                          disabled={busy || !!review}
                          onClick={() => {
                            setReview({ kind: "cast", id: p.id, choice });
                            setStatus("");
                          }}
                        >
                          {choice ? "Ja" : "Nein"}
                        </button>
                      ))}
                    </div>
                  )}
                  {!p.closed && p.mine && (
                    <button
                      type="button"
                      disabled={busy || !!review}
                      onClick={() => {
                        setReview({ kind: "close", id: p.id });
                        setStatus("");
                      }}
                    >
                      Abstimmung abschließen
                    </button>
                  )}
                  {!p.closed && (
                    <button
                      type="button"
                      disabled={blocked || busy}
                      onClick={() => draftNotice("Blind Vote in den Chat-Infos: " + p.question)}
                    >
                      Hinweis als Chatentwurf
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <label>
            Ja-oder-Nein-Frage
            <input
              value={question}
              maxLength={160}
              disabled={busy || !!review}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
          <button type="button" disabled={!question.trim() || busy || !!review} onClick={prepare}>
            Online-Abstimmung prüfen
          </button>
          {review && (
            <div
              className="grid gap-2 rounded-xl border border-border p-3"
              aria-label="Abstimmungsbestätigung"
            >
              <p>
                {review.kind === "create"
                  ? review.question
                  : review.kind === "cast"
                    ? `Stimme endgültig abgeben: ${review.choice ? "Ja" : "Nein"}`
                    : "Abschließen? Danach sind keine Stimmen mehr möglich; bei weniger als drei gültigen Stimmen bleibt das Ergebnis verborgen."}
              </p>
              <button type="button" disabled={busy} onClick={() => void submit()}>
                {review.kind === "create"
                  ? "Abstimmung erstellen"
                  : review.kind === "cast"
                    ? "Stimme bestätigen"
                    : "Abschluss bestätigen"}
              </button>
              <button type="button" disabled={busy} onClick={() => setReview(null)}>
                Abbrechen
              </button>
            </div>
          )}
          <p role="status">{status}</p>
        </div>
      )}
    </details>
  );
}
