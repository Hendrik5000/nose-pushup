import { useState } from "react";
import {
  challengeProgress,
  MAX_CHALLENGE_ROUNDS,
  MAX_GAME_CHALLENGES,
  readGameChallenges,
  saveGameChallenges,
  type GameChallenge,
} from "@/lib/game-challenges";
import { getAloOwner, localDay } from "@/lib/alo-store";

const FIELD = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm";
const inDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDay(date);
};

function load(owner: string): { challenges: GameChallenge[]; broken: boolean } {
  try {
    return { challenges: readGameChallenges(owner), broken: false };
  } catch {
    return { challenges: [], broken: true };
  }
}

/** Own goals for Alo's games, counted from the sessions Alo already keeps. */
export function GameChallenges({
  accountId,
  games,
  counts,
}: {
  accountId: string;
  games: readonly { game: string; title: string }[];
  counts: Readonly<Record<string, number>>;
}) {
  const [{ challenges, broken }, setState] = useState(() => load(accountId));
  const [game, setGame] = useState(games[0]?.game ?? "");
  const [rounds, setRounds] = useState("5");
  const [until, setUntil] = useState(() => inDays(7));
  const [status, setStatus] = useState("");
  const amount = Number(rounds);
  const ready =
    Number.isInteger(amount) &&
    amount >= 1 &&
    amount <= MAX_CHALLENGE_ROUNDS &&
    until >= localDay();

  const change = (next: (all: GameChallenge[]) => GameChallenge[], done: string) => {
    if (getAloOwner() !== accountId) return;
    try {
      saveGameChallenges(accountId, next(readGameChallenges(accountId)));
      setStatus(done);
    } catch {
      setStatus("Nicht gespeichert. Gerätespeicher prüfen.");
    }
    setState(load(accountId));
  };

  if (broken)
    return (
      <p role="alert" className="px-2 py-1 text-sm">
        Gespeicherte Challenges konnten nicht gelesen werden.
      </p>
    );
  return (
    <div className="space-y-3 px-2 py-1">
      <p className="text-xs text-muted-foreground">
        Dein eigenes Ziel, nur auf diesem Gerät. Alo zählt jede geöffnete Spielrunde. Dafür gibt es
        keine XP.
      </p>
      {challenges.length > 0 && (
        <ul className="space-y-2">
          {challenges.map((challenge) => {
            const title = games.find((one) => one.game === challenge.game)?.title ?? challenge.game;
            const { done, state } = challengeProgress(challenge, counts[challenge.game] ?? 0);
            return (
              <li key={challenge.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 text-sm">
                  <strong className="block break-words">
                    {title}: {done} von {challenge.rounds}
                  </strong>
                  <span
                    role="progressbar"
                    aria-label={`${title}: Fortschritt`}
                    aria-valuemin={0}
                    aria-valuemax={challenge.rounds}
                    aria-valuenow={done}
                    className="my-1 block h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <span
                      className="block h-full rounded-full bg-foreground"
                      style={{ width: `${(done / challenge.rounds) * 100}%` }}
                    />
                  </span>
                  <small className="text-muted-foreground">
                    {state === "reached"
                      ? "Geschafft"
                      : `${state === "over" ? "Abgelaufen am" : "Bis"} ${challenge.until.split("-").reverse().join(".")}`}
                  </small>
                </span>
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-full px-3 text-xs text-muted-foreground"
                  aria-label={`Challenge ${title} löschen`}
                  onClick={() =>
                    change((all) => all.filter((one) => one.id !== challenge.id), "Gelöscht.")
                  }
                >
                  Löschen
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {challenges.length < MAX_GAME_CHALLENGES && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
            Neue Challenge
          </summary>
          <div className="space-y-3 pb-2">
            <label className="block text-xs">
              Spiel
              <select
                className={FIELD}
                value={game}
                onChange={(event) => setGame(event.target.value)}
              >
                {games.map((one) => (
                  <option key={one.game} value={one.game}>
                    {one.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              Runden
              <input
                className={FIELD}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_CHALLENGE_ROUNDS}
                value={rounds}
                onChange={(event) => setRounds(event.target.value)}
              />
            </label>
            <label className="block text-xs">
              Bis
              <input
                className={FIELD}
                type="date"
                min={localDay()}
                value={until}
                onChange={(event) => setUntil(event.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!ready}
              className="min-h-11 rounded-full bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50"
              onClick={() =>
                change(
                  (all) => [
                    ...all,
                    {
                      id: crypto.randomUUID(),
                      game,
                      rounds: amount,
                      from: counts[game] ?? 0,
                      until,
                    },
                  ],
                  "Challenge gestartet.",
                )
              }
            >
              Challenge starten
            </button>
          </div>
        </details>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {status}
      </p>
    </div>
  );
}
