import { useState } from "react";
import { callSocial, type CoopChallenge } from "@/lib/social";
import { historyExercise } from "@/lib/workout-history";
import { BUTTON, ConfirmButton, FIELD, FriendChecks, SocialState, useSocial } from "./parts";

const load = () => callSocial<CoopChallenge[]>("coop_list");
const EXERCISES = ["pushup", "squat", "situp", "burpee"];

/** A goal that friends reach together. Alo counts stored trainings, nobody types numbers in. */
export function CoopChallenges({ userId }: { userId: string }) {
  const { data, failed, status, busy, reload, act } = useSocial<CoopChallenge[]>(load);
  const [title, setTitle] = useState("");
  const [exercise, setExercise] = useState(EXERCISES[0]);
  const [goal, setGoal] = useState("500");
  const [days, setDays] = useState("7");
  const [friends, setFriends] = useState<string[]>([]);
  if (!data) return <SocialState failed={failed} onRetry={() => void reload()} />;
  const amount = Number(goal);
  const ready =
    !!title.trim() &&
    Number.isInteger(amount) &&
    amount >= 1 &&
    amount <= 100_000 &&
    friends.length;
  const answer = (id: string, join: boolean, done: string) =>
    act(() => callSocial("coop_answer", { p_challenge: id, p_join: join }), done);
  return (
    <section
      className="mt-4 space-y-4 rounded-3xl border border-border bg-card/60 p-5"
      aria-labelledby="coop-title"
    >
      <h2 id="coop-title" className="text-sm font-medium text-muted-foreground">
        Gemeinsame Challenges
      </h2>
      {data.length === 0 && <p className="text-sm">Noch keine gemeinsame Challenge.</p>}
      {data.map((one) => {
        const done = one.people.reduce((sum, person) => sum + Number(person.count), 0);
        const over = Date.parse(one.endsAt) <= Date.now();
        return (
          <article key={one.id} className="space-y-2" aria-label={one.title}>
            <h3 className="break-words font-semibold">{one.title}</h3>
            <p className="text-sm">
              {done.toLocaleString("de-DE")} von {one.goal.toLocaleString("de-DE")} ·{" "}
              {historyExercise(one.exercise).name} ·{" "}
              {done >= one.goal
                ? "geschafft"
                : over
                  ? "beendet"
                  : `bis ${new Date(one.endsAt).toLocaleDateString("de-DE")}`}
            </p>
            <progress
              className="h-2 w-full"
              aria-label={`${one.title}: gemeinsamer Fortschritt`}
              value={Math.min(done, one.goal)}
              max={one.goal}
            />
            <ul className="text-sm text-muted-foreground">
              {one.people.map((person, index) => (
                <li key={index} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{person.own ? "Du" : person.name}</span>
                  <span className="tabular-nums">
                    {person.joined ? Number(person.count).toLocaleString("de-DE") : "eingeladen"}
                  </span>
                </li>
              ))}
            </ul>
            {!one.joined && !over ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BUTTON}
                  disabled={busy}
                  onClick={() => void answer(one.id, true, "Du bist dabei. Ab jetzt zählt es.")}
                >
                  Mitmachen
                </button>
                <button
                  type="button"
                  className={BUTTON}
                  disabled={busy}
                  onClick={() => void answer(one.id, false, "Abgelehnt.")}
                >
                  Ablehnen
                </button>
              </div>
            ) : (
              <ConfirmButton
                label={one.owner ? "Löschen" : "Verlassen"}
                question={
                  one.owner
                    ? "Diese Challenge für alle löschen? Trainings bleiben erhalten."
                    : "Diese Challenge verlassen? Dein Anteil zählt dann nicht mehr mit."
                }
                confirm={one.owner ? "Ja, löschen" : "Ja, verlassen"}
                disabled={busy}
                onConfirm={() => void answer(one.id, false, one.owner ? "Gelöscht." : "Verlassen.")}
              />
            )}
          </article>
        );
      })}
      <details>
        <summary className="min-h-11 content-center text-sm font-medium">Neue Challenge</summary>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready) return;
            void act(
              () =>
                callSocial("coop_create", {
                  p_title: title,
                  p_exercise: exercise,
                  p_goal: amount,
                  p_days: Number(days),
                  p_friends: friends,
                }),
              "Gestartet. Deine Freunde müssen noch zusagen.",
            ).then((saved) => {
              if (!saved) return;
              setTitle("");
              setFriends([]);
            });
          }}
        >
          <label className="block text-sm">
            Name
            <input
              className={FIELD}
              value={title}
              maxLength={60}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            Übung
            <select
              className={FIELD}
              value={exercise}
              onChange={(event) => setExercise(event.target.value)}
            >
              {EXERCISES.map((id) => (
                <option key={id} value={id}>
                  {historyExercise(id).name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Gemeinsames Ziel
            <input
              className={FIELD}
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            Dauer
            <select
              className={FIELD}
              value={days}
              onChange={(event) => setDays(event.target.value)}
            >
              <option value="7">1 Woche</option>
              <option value="14">2 Wochen</option>
              <option value="30">30 Tage</option>
            </select>
          </label>
          <FriendChecks
            userId={userId}
            legend="Wer macht mit?"
            chosen={friends}
            onChange={(ids) => setFriends(ids.slice(0, 9))}
          />
          <p className="text-xs text-muted-foreground">
            Alle in der Challenge sehen die Summe jeder Person für diese Übung.
          </p>
          <button type="submit" className={BUTTON} disabled={busy || !ready}>
            Starten
          </button>
        </form>
      </details>
      <p role="status" className="text-sm">
        {status}
      </p>
    </section>
  );
}
