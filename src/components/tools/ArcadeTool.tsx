import { useEffect, useRef, useState } from "react";
import { Send, Swords } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { Standings } from "@/components/compete/Standings";
import { supabase } from "@/integrations/supabase/client";
import { celebrate } from "@/lib/alo-alive";
import { calendarDate } from "@/lib/alo-calendar";
import {
  ARCADE_GAMES,
  arcadeStreak,
  DUEL_NAMES,
  DUEL_ROUNDS,
  gameOfDay,
  rankOf,
  readResult,
  resultCode,
  totalOf,
  type ArcadeRow,
} from "@/lib/arcade";
import { feedbackSuccess, feedbackWin } from "@/lib/feedback";
import { GAME_PARTS } from "./arcade-parts";
import { RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";
import "./arcade.css";

type List = ReturnType<typeof useAloList<"arcade">>;

export function ArcadeTool({ userId }: ToolProps) {
  const list = useAloList("arcade", userId);
  const [day] = useState(() => calendarDate());
  const [round, setRound] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const id = gameOfDay(day);
  const Game = GAME_PARTS[id];
  const { name, hint } = ARCADE_GAMES[id];
  const ranking = rankOf(list.rows, "game", day);
  const own = ranking.find((row) => !row.who);
  const streak = arcadeStreak(list.rows, day);
  if (playing)
    return (
      <div className="arcade" data-game={id}>
        <Game
          key={round}
          seed={day}
          done={(points) => {
            setPlaying(false);
            setScore(points);
            if (own && totalOf(own) >= points) return;
            if (own) list.change(own.id, { scores: [points] });
            else list.add({ day, kind: "game", scores: [points], who: "" });
            feedbackWin();
          }}
        />
      </div>
    );
  return (
    <>
      <div className="arcade-head">
        <small>{shortDate(day)}</small>
        <h3>{name}</h3>
        <p>{hint}</p>
        {score !== null && <Score value={score} of={100} best={own && totalOf(own) === score} />}
        <button
          type="button"
          className="tool-main"
          onClick={() => {
            setRound(round + 1);
            setPlaying(true);
          }}
        >
          {own ? "Noch einmal" : "Spielen"}
        </button>
        {streak > 1 && <p>{streak} Tage in Folge gespielt</p>}
      </div>
      <Friends userId={userId} list={list} kind="game" day={day} />
    </>
  );
}

export function DuelTool({ userId }: ToolProps) {
  const list = useAloList("arcade", userId);
  const [day] = useState(() => calendarDate());
  const [scores, setScores] = useState<number[] | null>(null);
  const own = list.rows.find((row) => row.kind === "duel" && row.day === day && !row.who);
  const round = scores ? DUEL_ROUNDS[scores.length] : undefined;
  if (scores && round) {
    const Game = GAME_PARTS[round];
    return (
      <div className="arcade" data-game={round}>
        <Rounds scores={scores} now={scores.length} />
        <p className="arcade-say">{ARCADE_GAMES[round].hint}</p>
        <Game
          key={round}
          seed={`duel ${day}`}
          done={(points) => {
            const next = [...scores, points];
            setScores(next);
            if (next.length < DUEL_ROUNDS.length) return;
            feedbackWin();
            if (!own) list.add({ day, kind: "duel", scores: next, who: "" });
          }}
        />
      </div>
    );
  }
  return (
    <>
      <div className="arcade-head">
        <Swords aria-hidden="true" />
        <h3>Duell vom {shortDate(day)}</h3>
        {own ? (
          <>
            <Score value={totalOf(own)} of={400} best />
            <Rounds scores={own.scores} />
          </>
        ) : (
          <>
            <p>Wissen, Reaktion, Logik und Geschick. Alle bekommen heute dieselben Aufgaben.</p>
            <button type="button" className="tool-main" onClick={() => setScores([])}>
              Duell beginnen
            </button>
            <p>Du hast einen Versuch.</p>
          </>
        )}
      </div>
      <Friends userId={userId} list={list} kind="duel" day={day} />
    </>
  );
}

function Score({ value, of, best }: { value: number; of: number; best?: boolean }) {
  const place = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (best && value > 0) celebrate(place.current);
  }, [best, value]);
  return (
    <p className="arcade-score" ref={place} role="status">
      <strong>
        <CountUp value={value} />
      </strong>
      von {of} Punkten
    </p>
  );
}

function Rounds({ scores, now }: { scores: readonly number[]; now?: number }) {
  return (
    <ol className="arcade-rounds">
      {DUEL_ROUNDS.map((round, index) => (
        <li key={round} aria-current={index === now ? "step" : undefined}>
          <span>{DUEL_NAMES[round]}</span>
          <strong>{scores[index] ?? "–"}</strong>
        </li>
      ))}
    </ol>
  );
}

/** Results travel as a message that is sent and pasted by hand. Nothing is sent by itself. */
function Friends({
  userId,
  list,
  kind,
  day,
}: {
  userId: string;
  list: List;
  kind: ArcadeRow["kind"];
  day: string;
}) {
  const [pasted, setPasted] = useState("");
  const [note, setNote] = useState("");
  const ranking = rankOf(list.rows, kind, day);
  const own = ranking.find((row) => !row.who);
  const hidden = kind === "duel" && !own;
  const others = ranking.filter((row) => row.who);
  const send = async () => {
    if (!own) return;
    const { data } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle();
    const code = resultCode({ ...own, who: data?.display_name ?? "Alo" });
    const what = kind === "duel" ? "Tagesduell" : `„${ARCADE_GAMES[gameOfDay(day)].name}“`;
    const text = `Meine Punkte im ${what} vom ${shortDate(day)}: ${totalOf(own)}. Spiel in Alo dagegen und füge diese Nachricht dort ein: ${code}`;
    if (typeof navigator.share === "function")
      return navigator.share({ text }).catch(() => undefined);
    try {
      await navigator.clipboard.writeText(text);
      setNote("Kopiert. Füge es bei deinem Freund in Nexus ein.");
    } catch {
      setNote(text);
    }
  };
  return (
    <section className="arcade-friends">
      <h3>Mit Freunden</h3>
      {hidden && others.length > 0 && (
        <p>
          {others.map((row) => row.who).join(", ")}{" "}
          {others.length === 1 ? "hat schon gespielt." : "haben schon gespielt."} Die Punkte siehst
          du nach deinem Duell.
        </p>
      )}
      {!hidden && others.length > 0 && (
        <Standings
          key={`${kind} ${day}`}
          me="me"
          unit={["Punkt", "Punkte"]}
          people={ranking.map((row) => ({
            id: row.who || "me",
            name: row.who || "Du",
            detail:
              kind === "duel"
                ? row.scores.map((value, i) => `${DUEL_NAMES[DUEL_ROUNDS[i]]} ${value}`).join(", ")
                : undefined,
            value: totalOf(row),
          }))}
          own="dein Ergebnis"
        />
      )}
      {own && (
        <button type="button" className="tool-go" onClick={() => void send()}>
          <Send aria-hidden="true" />
          Ergebnis an Freunde schicken
        </button>
      )}
      <form
        className="tool-form"
        onSubmit={(event) => {
          event.preventDefault();
          const found = readResult(pasted);
          if (!found) return setNote("In diesem Text steckt kein Ergebnis aus Alo.");
          if (found.day !== day || found.kind !== kind)
            return setNote(
              found.kind !== kind
                ? "Das Ergebnis gehört zum anderen Spiel."
                : `Das Ergebnis ist vom ${shortDate(found.day)}, nicht von heute.`,
            );
          const before = list.rows.find(
            (row) => row.kind === kind && row.day === day && row.who === found.who,
          );
          const saved = before ? list.change(before.id, { scores: found.scores }) : list.add(found);
          if (!saved) return;
          feedbackSuccess();
          setPasted("");
          setNote(`${found.who} ist dabei.`);
        }}
      >
        <label className="tool-field">
          Nachricht von einem Freund einfügen
          <textarea
            rows={2}
            maxLength={1000}
            value={pasted}
            placeholder="ALO …"
            onChange={(event) => setPasted(event.target.value)}
          />
        </label>
        <button type="submit" disabled={!pasted.trim()}>
          Übernehmen
        </button>
      </form>
      {note && <p role="status">{note}</p>}
      {others.length > 0 && (
        <details>
          <summary>Eingetragene Freunde</summary>
          <ul className="arcade-people">
            {others.map((row) => (
              <li key={row.id}>
                <PersonAvatar id={row.who} name={row.who} />
                <span>{row.who}</span>
                <RemoveButton
                  label={`Ergebnis von ${row.who}`}
                  onClick={() => list.remove([row.id], "Ergebnis")}
                />
              </li>
            ))}
          </ul>
        </details>
      )}
      {list.error && <p role="alert">{list.error}</p>}
      <p className="tool-note">
        Alo verschickt nichts von selbst. Ergebnisse kommen nur über eure Nachrichten zusammen und
        zählen auf Vertrauen.
      </p>
    </section>
  );
}
