import { AloConnect } from "./mira/AloConnect";
import { OnlineConnectRound } from "./OnlineConnectRound";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  createPrivateTournament,
  readPrivateTournaments,
  confirmTournamentWinner,
  undoTournamentWinner,
  removePrivateTournament,
  tournamentRounds,
  PRIVATE_TOURNAMENT_CHANGED,
  type PrivateTournament,
} from "@/lib/alo-private-tournament";

export function PrivateTournamentPanel() {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const owner = getAloOwner();
  if (!owner) return null;
  return <TournamentBody key={owner + ":" + epoch} owner={owner} epoch={epoch} />;
}
function TournamentBody({ owner, epoch }: { owner: string; epoch: number }) {
  const [rows, setRows] = useState<PrivateTournament[]>([]);
  const [ready, setReady] = useState(false);
  const [challenge, setChallenge] = useState("");
  const [name, setName] = useState("");
  const [players, setPlayers] = useState(["", "", "", ""]);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    id: string;
    matchId: string;
    winnerId: string;
    expected: number;
    name: string;
  } | null>(null);
  const [remove, setRemove] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => {
      try {
        setRows(readPrivateTournaments(owner, epoch));
        setReady(true);
      } catch (e) {
        setReady(false);
        setRows([]);
        setMessage(e instanceof Error ? e.message : "Turniere nicht verfügbar.");
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener(PRIVATE_TOURNAMENT_CHANGED, refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener(PRIVATE_TOURNAMENT_CHANGED, refresh);
    };
  }, [owner, epoch]);
  const action = (fn: () => PrivateTournament[], success: string) => {
    try {
      const next = fn();
      setRows(next);
      setMessage(success);
      return next;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Nicht gespeichert.");
      return null;
    }
  };
  const tournament = rows.find((t) => t.id === selected) ?? rows[0];
  const rounds = tournament ? tournamentRounds(tournament) : [];
  const winner = rounds.at(-1)?.[0]?.winner;
  const roundTitle = (round: number) =>
    round === rounds.length - 1
      ? "Finale"
      : round === rounds.length - 2
        ? "Halbfinale"
        : "Viertelfinale";
  return (
    <details className="alo-fold mt-4">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">
        Privates Turnier · {rows.length}
      </summary>
      <div className="space-y-3">
        <OnlineConnectRound owner={owner} epoch={epoch} planName={name} planChallenge={challenge} />
        <p className="text-xs text-muted-foreground">
          Gemeinsam an einem Gerät einen K.-o.-Turnierbaum durchführen. Ergebnisse tragt ihr selbst
          ein; keine Online-Synchronisierung, XP, Elo oder automatische Einladungen.
        </p>
        {rows.length > 0 && (
          <label className="block text-xs">
            Turnier auswählen
            <select
              className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
              value={tournament?.id ?? ""}
              onChange={(event) => {
                setSelected(event.target.value);
                setConfirm(null);
                setRemove(null);
              }}
            >
              {rows.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {tournament && (
          <section aria-label={`Turnierbaum ${tournament.name}`} className="space-y-3">
            <h4 className="overflow-x-auto font-semibold">{tournament.name}</h4>
            {tournament.challenge && <p>Freiwillige Aufgabe · {tournament.challenge}</p>}
            {winner && (
              <p className="rounded-xl border p-3 font-semibold" role="status">
                Turniersieg: {winner.name}
              </p>
            )}
            <div className="grid gap-3">
              {rounds.map((matches, index) => (
                <section key={index} aria-label={roundTitle(index)} className="min-w-0 space-y-2">
                  <h5 className="text-xs font-semibold">{roundTitle(index)}</h5>
                  {matches.map((match) => (
                    <article key={match.id} className="rounded-xl border p-2">
                      <p className="mb-1 text-[11px] text-muted-foreground">
                        Spiel {match.position + 1}
                      </p>
                      {match.players.map((player, i) => (
                        <div key={i} className="flex min-h-11 items-center gap-2">
                          <span className="min-w-0 flex-1 overflow-x-auto text-sm">
                            {player?.name ?? "Noch offen"}
                            {player && match.winner?.id === player.id ? " ✓" : ""}
                          </span>
                          {player && match.players.every(Boolean) && !match.winner && (
                            <button
                              type="button"
                              className="min-h-11 rounded-xl border px-2 text-xs"
                              disabled={!ready || !!confirm}
                              aria-label={`${player.name} als Sieger wählen`}
                              onClick={() =>
                                setConfirm({
                                  id: tournament.id,
                                  matchId: match.id,
                                  winnerId: player.id,
                                  expected: tournament.results.length,
                                  name: player.name,
                                })
                              }
                            >
                              Sieg
                            </button>
                          )}
                        </div>
                      ))}
                    </article>
                  ))}
                </section>
              ))}
            </div>
            {confirm && (
              <div className="rounded-xl border p-3" role="group" aria-label="Ergebnis bestätigen">
                <p className="text-sm">{confirm.name} hat gewonnen?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-xl bg-primary px-3 text-xs text-primary-foreground"
                    disabled={!ready}
                    onClick={() => {
                      action(
                        () =>
                          confirmTournamentWinner(
                            owner,
                            epoch,
                            confirm.id,
                            confirm.matchId,
                            confirm.winnerId,
                            confirm.expected,
                          ),
                        "Ergebnis bestätigt.",
                      );
                      setConfirm(null);
                    }}
                  >
                    Bestätigen
                  </button>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3 text-xs"
                    onClick={() => setConfirm(null)}
                  >
                    Abbrechen
                  </button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {tournament.results.length > 0 && (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border px-3 text-xs"
                  disabled={!ready || !!confirm}
                  onClick={() =>
                    action(
                      () =>
                        undoTournamentWinner(
                          owner,
                          epoch,
                          tournament.id,
                          tournament.results.length,
                        ),
                      "Letztes Ergebnis zurückgenommen.",
                    )
                  }
                >
                  Letztes Ergebnis zurücknehmen
                </button>
              )}
              {remove === tournament.id ? (
                <>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3 text-xs"
                    disabled={!ready}
                    onClick={() => {
                      if (
                        action(
                          () => removePrivateTournament(owner, epoch, tournament.id),
                          "Turnier entfernt.",
                        )
                      ) {
                        setRemove(null);
                        setSelected(null);
                        setConfirm(null);
                      }
                    }}
                  >
                    Entfernen bestätigen
                  </button>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3 text-xs"
                    onClick={() => setRemove(null)}
                  >
                    Abbrechen
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border px-3 text-xs"
                  disabled={!ready || !!confirm}
                  onClick={() => setRemove(tournament.id)}
                >
                  Turnier entfernen …
                </button>
              )}
            </div>
          </section>
        )}
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
            Neues Turnier · Alo Connect
          </summary>
          <AloConnect
            owner={owner}
            challenge={challenge}
            setChallenge={setChallenge}
            apply={setName}
            name={name}
            players={players}
          />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const next = action(
                () => createPrivateTournament(owner, epoch, name, players, challenge),
                "Turnier angelegt.",
              );
              if (next) {
                setSelected(next[0].id);
                setName("");
                setChallenge("");
                setPlayers(["", "", "", ""]);
                setConfirm(null);
              }
            }}
            className="space-y-2"
          >
            <label className="block text-xs">
              Turniername
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
                disabled={!ready}
              />
            </label>
            <label className="block text-xs">
              Teilnehmerzahl
              <select
                className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
                value={players.length}
                disabled={!ready}
                onChange={(event) =>
                  setPlayers((prev) =>
                    Array.from({ length: Number(event.target.value) }, (_, i) => prev[i] ?? ""),
                  )
                }
              >
                <option value={4}>4 Personen</option>
                <option value={8}>8 Personen</option>
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              Je zwei aufeinanderfolgende Namen spielen die erste Runde.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {players.map((player, index) => (
                <label key={index} className="block text-xs">
                  Person {index + 1}
                  <input
                    required
                    maxLength={60}
                    value={player}
                    disabled={!ready}
                    onChange={(event) =>
                      setPlayers((prev) =>
                        prev.map((name, i) => (i === index ? event.target.value : name)),
                      )
                    }
                    className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm"
                  />
                </label>
              ))}
            </div>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
              disabled={!ready || !!confirm || !name.trim() || players.some((p) => !p.trim())}
            >
              Turnierbaum erstellen
            </button>
          </form>
        </details>
        {message && (
          <p role="status" className="text-xs">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
