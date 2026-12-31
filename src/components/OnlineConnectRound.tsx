import { useCallback, useEffect, useRef, useState } from "react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { supabase } from "@/integrations/supabase/client";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { ContentActions } from "@/components/alo/ContentActions";
import {
  actConnectRound,
  asConnectRoundClient,
  createConnectRound,
  listConnectRounds,
  mayMarkChallenge,
  roundNotice,
  type ConnectRound,
  type NewRound,
  type RoundAction,
} from "@/lib/alo-connect-round";

type Props = { owner: string; epoch: number; planName: string; planChallenge: string };
type Review =
  | { kind: "create"; value: NewRound }
  | { kind: "action"; value: RoundAction; label: string };
const stateLabel = {
  pending: "Einladung offen",
  accepted: "Runde vereinbart",
  declined: "Abgelehnt",
  cancelled: "Abgesagt",
  completed: "Ergebnis gemeinsam bestätigt",
} as const;
export function OnlineConnectRound({ owner, epoch, planName, planChallenge }: Props) {
  const mounted = useRef(false),
    sequence = useRef(0),
    locked = useRef(false);
  const [open, setOpen] = useState(false);
  const [rounds, setRounds] = useState<ConnectRound[] | null>(null);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [failure, setFailure] = useState(false);
  const [peer, setPeer] = useState("");
  const [title, setTitle] = useState("");
  const [challenge, setChallenge] = useState("");
  const [loserOnly, setLoserOnly] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const current = useCallback(
    () => mounted.current && getAloOwner() === owner && getAloOwnerEpoch() === epoch,
    [owner, epoch],
  );
  const refresh = useCallback(async () => {
    if (!current()) return;
    const seq = ++sequence.current;
    const [rows, people] = await Promise.all([
      listConnectRounds(asConnectRoundClient(supabase), { owner, current }),
      loadFriendEntries(owner).catch(() => null),
    ]);
    if (!current() || seq !== sequence.current) return;
    setRounds(rows);
    setFriends(people ?? []);
    setFailure(rows === null || people === null);
  }, [owner, current]);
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
  const friendName = (id: string) =>
    friends.find((f) => f.id === id)?.displayName ?? "Bestätigter Freund";
  const prepare = (action: RoundAction, label: string) => {
    setReview({ kind: "action", value: action, label });
    setStatus("");
  };
  const submit = async () => {
    if (!review || !current() || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const client = asConnectRoundClient(supabase),
        scope = { owner, current };
      const ok =
        review.kind === "create"
          ? await createConnectRound(client, scope, review.value)
          : await actConnectRound(client, scope, review.value);
      if (!current()) return;
      if (ok) {
        setReview(null);
        setStatus(
          review.kind === "create" ? "Einladung im Alo-Konto gespeichert." : "Änderung bestätigt.",
        );
        if (review.kind === "create") {
          setPeer("");
          setTitle("");
          setChallenge("");
          setLoserOnly(false);
        }
      } else setStatus("Nicht bestätigt. Bitte aktualisieren oder erneut versuchen.");
      await refresh();
    } finally {
      locked.current = false;
      if (current()) setBusy(false);
    }
  };
  return (
    <details
      className="alo-fold"
      data-connect-rounds
      open={open}
      onToggle={(e) => {
        if (e.currentTarget !== e.target) return;
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) {
          sequence.current++;
          setRounds(null);
          setFriends([]);
          setReview(null);
        }
      }}
    >
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        Gemeinsame Schachrunde
      </summary>
      {open && (
        <div className="grid gap-3 text-sm">
          <p>
            Verabredet eine konkrete gemeinsame Runde mit einem bestätigten Freund. Ihr spielt auf
            einem Gerät oder anderweitig Schach und bestätigt das Ergebnis beide. Noch keine
            Online-Synchronisierung der Schachzüge, XP oder Rangliste.
          </p>
          <button
            type="button"
            className="min-h-11 rounded-xl border"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Runden aktualisieren
          </button>
          {failure && (
            <p role="status">
              Die Kontoabfrage ist teilweise nicht verfügbar. Bitte erneut versuchen.
            </p>
          )}
          {rounds === null && !failure ? (
            <p role="status">Runden werden geladen …</p>
          ) : rounds?.length === 0 ? (
            <p>Noch keine gemeinsamen Runden.</p>
          ) : null}
          <ul className="grid gap-2">
            {rounds?.map((r) => (
              <li key={r.id} className="grid min-w-0 gap-2 rounded-xl border p-3">
                <strong className="break-words">{r.title}</strong>
                <p>
                  {friendName(r.peer)} · {r.id.slice(0, 8)} · {stateLabel[r.state]}
                  {r.expired ? " (abgelaufen)" : ""}
                </p>
                {r.state === "pending" && !r.host && !r.expired && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border"
                      disabled={busy || !!review}
                      onClick={() =>
                        prepare({ id: r.id, action: "accept" }, "Diese Schachrunde annehmen?")
                      }
                    >
                      Annehmen
                    </button>
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border"
                      disabled={busy || !!review}
                      onClick={() =>
                        prepare({ id: r.id, action: "decline" }, "Diese Einladung ablehnen?")
                      }
                    >
                      Ablehnen
                    </button>
                  </div>
                )}
                {r.state === "pending" && r.host && (
                  <ContentActions
                    userId={owner}
                    text={roundNotice(r)}
                    title="Schachrunde"
                    source="Alo Connect"
                    triggerLabel="Rundeneinladung als Nexus-Entwurf"
                    draftOnly
                  />
                )}
                {((r.state === "pending" && r.host) || r.state === "accepted") && (
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border"
                    disabled={busy || !!review}
                    onClick={() => prepare({ id: r.id, action: "cancel" }, "Runde absagen?")}
                  >
                    Runde absagen
                  </button>
                )}
                {r.state === "accepted" && (
                  <>
                    <p>
                      {r.ownResult
                        ? r.otherReported
                          ? "Ergebnisse stimmen noch nicht überein."
                          : "Wartet auf die Bestätigung deines Freundes."
                        : "Wie ist die Partie ausgegangen?"}
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ["Ich gewann", r.host ? "host" : "guest"],
                          ["Freund gewann", r.host ? "guest" : "host"],
                          ["Remis", "draw"],
                        ] as const
                      ).map(([label, result]) => (
                        <button
                          type="button"
                          className="min-h-11 rounded-xl border px-1 text-xs"
                          key={result}
                          disabled={busy || !!review}
                          onClick={() =>
                            prepare({ id: r.id, action: "report", result }, label + " bestätigen?")
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {r.state === "completed" && (
                  <p>
                    {r.ownResult === "draw"
                      ? "Remis"
                      : r.ownResult === (r.host ? "host" : "guest")
                        ? "Du hast gewonnen."
                        : "Dein Freund hat gewonnen."}
                  </p>
                )}
                {r.challenge && (
                  <p className="break-words">
                    Freiwillige Aufgabe{r.loserOnly ? " nach Niederlage" : ""}: {r.challenge}
                  </p>
                )}
                {mayMarkChallenge(r) && (
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border"
                    disabled={busy || !!review}
                    onClick={() =>
                      prepare(
                        { id: r.id, action: "challenge_done" },
                        "Freiwillige Aufgabe als erledigt markieren? Kein Training und keine XP werden verbucht.",
                      )
                    }
                  >
                    Aufgabe freiwillig erledigt
                  </button>
                )}
                {r.ownDone && <p>Du hast die Aufgabe für dich als erledigt markiert.</p>}
              </li>
            ))}
          </ul>
          {planName.trim() && (
            <button
              type="button"
              className="min-h-11 rounded-xl border"
              disabled={!!review || busy}
              onClick={() => {
                setTitle(planName.slice(0, 60));
                setChallenge(planChallenge.slice(0, 120));
                setLoserOnly(/niederlage/i.test(planChallenge));
              }}
            >
              Aktuellen Alo-Connect-Plan übernehmen
            </button>
          )}
          <label>
            Bestätigten Freund auswählen
            <select
              className="min-h-11 w-full rounded-xl border bg-background p-2"
              value={peer}
              disabled={busy || !!review}
              onChange={(e) => setPeer(e.target.value)}
            >
              <option value="">Auswählen</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.displayName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Name oder Termin der Schachrunde
            <input
              className="min-h-11 w-full rounded-xl border bg-background p-2"
              value={title}
              maxLength={60}
              disabled={busy || !!review}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Freiwillige Aufgabe (optional)
            <input
              className="min-h-11 w-full rounded-xl border bg-background p-2"
              value={challenge}
              maxLength={120}
              disabled={busy || !!review}
              onChange={(e) => setChallenge(e.target.value)}
            />
          </label>
          {challenge.trim() && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={loserOnly}
                disabled={busy || !!review}
                onChange={(e) => setLoserOnly(e.target.checked)}
              />{" "}
              Nur freiwillig nach Niederlage
            </label>
          )}
          <button
            type="button"
            className="min-h-11 rounded-xl border"
            disabled={busy || !!review || !title.trim() || !friends.some((f) => f.id === peer)}
            onClick={() => {
              try {
                setReview({
                  kind: "create",
                  value: {
                    id: crypto.randomUUID(),
                    peer,
                    title: title.trim(),
                    challenge: challenge.trim(),
                    loserOnly: !!challenge.trim() && loserOnly,
                  },
                });
                setStatus("");
              } catch {
                setStatus("Sichere Runde konnte nicht vorbereitet werden.");
              }
            }}
          >
            Rundeneinladung prüfen
          </button>
          {review && (
            <div className="grid gap-2 rounded-xl border p-3" aria-label="Rundenbestätigung">
              <p>
                {review.kind === "create"
                  ? `${friendName(review.value.peer)} zur Schachrunde „${review.value.title}“ einladen? Die Runde erscheint im Konto dieses Freundes. Keine Chatnachricht wird automatisch gesendet.`
                  : review.label}
              </p>
              <button
                type="button"
                className="min-h-11 rounded-xl border"
                disabled={busy}
                onClick={() => void submit()}
              >
                {review.kind === "create" ? "Rundeneinladung bestätigen" : "Bestätigen"}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl border"
                disabled={busy}
                onClick={() => setReview(null)}
              >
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
