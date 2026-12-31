import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Dumbbell, LockKeyhole, Send } from "lucide-react";
import { LoadProblem } from "@/components/alo/LoadProblem";
import { PersonAvatar } from "@/components/compete/PersonAvatar";
import { Standings } from "@/components/compete/Standings";
import { useWorkoutRows } from "@/hooks/useWorkoutRows";
import { celebrate } from "@/lib/alo-alive";
import {
  bossFight,
  bossMark,
  bossOf,
  BOSSES,
  hitCode,
  joinHits,
  newBossTeam,
  openBosses,
  type BossRow,
} from "@/lib/boss";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import { offerUndo } from "@/lib/undo";
import { ownName, sendToFriends } from "@/lib/friend-message";
import type { HistoryWorkout } from "@/lib/workout-history";
import { BossArt } from "./BossArt";
import { FriendPaste } from "./FriendPaste";
import { RemoveButton, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";
import "./boss.css";

const tone = (turn: number) => ({ "--boss-turn": turn }) as CSSProperties;
const number = (value: number) => value.toLocaleString("de-DE");

export function BossTool({ userId, close }: ToolProps) {
  const list = useAloList("boss", userId);
  const { rows, retry } = useWorkoutRows(userId, 366);
  const [won, setWon] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const paste = (text: string) => {
    const joined = joinHits(list.rows, text, userId, new Date().toISOString());
    if ("problem" in joined) {
      setNote(joined.problem);
      return false;
    }
    const saved =
      "start" in joined ? list.add(joined.start) : list.change(joined.id, joined.change);
    if (!saved) return false;
    feedbackSuccess();
    setNote(
      `${joined.names.join(", ")} ${joined.names.length === 1 ? "kämpft" : "kämpfen"} mit dir.${
        "start" in joined ? " Deine Treffer zählen ab jetzt." : ""
      }`,
    );
    return true;
  };
  const running = list.rows.find((row) => !row.beaten || row.id === won);
  if (running)
    return rows === "failed" ? (
      <LoadProblem onRetry={retry}>Deine Treffer sind gerade nicht lesbar.</LoadProblem>
    ) : (
      <Fight
        key={running.id}
        userId={userId}
        row={running}
        rows={rows}
        close={close}
        onChange={(values) => {
          if (values.beaten) setWon(running.id);
          list.change(running.id, values);
        }}
        onLeave={() => {
          if (running.beaten) setWon(null);
          else list.remove([running.id], "Kampf");
          setNote("");
        }}
        paste={paste}
        note={note || list.error}
        onNote={setNote}
      />
    );
  const open = openBosses(list.rows);
  return (
    <>
      <p className="tool-line">
        Such dir einen Gegner. Jede Wiederholung, die du ab jetzt speicherst, trifft ihn.
      </p>
      <ul className="boss-list">
        {BOSSES.map((boss, index) => {
          const beaten = list.rows.filter((row) => row.boss === boss.id && row.beaten).length;
          const locked = index >= open;
          return (
            <li key={boss.id}>
              <button
                type="button"
                disabled={locked}
                data-boss=""
                style={tone(boss.turn)}
                onClick={() => {
                  feedbackTap();
                  list.add({
                    boss: boss.id,
                    since: new Date().toISOString(),
                    seen: 0,
                    beaten: "",
                  });
                }}
              >
                <BossArt id={boss.id} />
                <strong>{boss.name}</strong>
                <small>
                  {locked ? (
                    <>
                      <LockKeyhole data-picture="" aria-hidden="true" /> Erst{" "}
                      {BOSSES[index - 1].name} besiegen
                    </>
                  ) : beaten ? (
                    <>
                      <Check data-picture="" aria-hidden="true" /> {beaten}-mal besiegt
                    </>
                  ) : (
                    `${number(boss.hp)} Leben`
                  )}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      <section className="boss-team">
        <h3>Bei einem Freund mitkämpfen</h3>
        <FriendPaste onText={paste} />
        {note && <p role="status">{note}</p>}
      </section>
      {list.error && <p role="alert">{list.error}</p>}
    </>
  );
}

function Fight({
  userId,
  row,
  rows,
  close,
  onChange,
  onLeave,
  paste,
  note,
  onNote,
}: {
  userId: string;
  row: BossRow;
  rows: HistoryWorkout[] | null;
  close: () => void;
  onChange: (values: Partial<BossRow>) => void;
  onLeave: () => void;
  paste: (text: string) => boolean;
  note: string;
  onNote: (note: string) => void;
}) {
  const boss = bossOf(row.boss);
  const fight = bossFight(row, rows ?? []);
  // Starts from what was seen last, so the new hits are played in front of one's eyes.
  const [shown, setShown] = useState(row.seen);
  const stage = useRef<HTMLDivElement>(null);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });
  const { damage, beaten } = fight;
  const ready = rows !== null;
  const hit = ready && damage > row.seen;
  useEffect(() => {
    if (!ready || row.beaten) return;
    const timer = window.setTimeout(() => {
      setShown(damage);
      if (beaten) {
        celebrate(stage.current);
        feedbackSuccess();
        change.current({ seen: damage, beaten: new Date().toISOString() });
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [ready, damage, beaten, row.beaten]);
  // What was watched is kept when the fight is left, and only then: until there it can be replayed.
  const seen = useRef({ damage, stored: row.seen, beaten });
  useEffect(() => {
    seen.current = { damage, stored: row.seen, beaten };
  });
  useEffect(
    () => () => {
      const { damage: now, stored, beaten: over } = seen.current;
      if (now > stored && !over) change.current({ seen: now });
    },
    [],
  );
  const friends = row.friends ?? [];
  const send = async () => {
    const team = row.team ?? newBossTeam();
    if (!row.team) onChange({ team });
    const who = await ownName(userId);
    const code = hitCode({ boss: boss.id, team, by: bossMark(userId), who, damage: fight.own });
    onNote(
      await sendToFriends(
        `${
          fight.own
            ? `Ich habe ${boss.name} in Alo schon ${number(fight.own)} Leben genommen.`
            : `Ich kämpfe in Alo gegen ${boss.name}.`
        } Kämpf mit: Öffne in Alo den Boss-Kampf und füge diese Nachricht dort ein: ${code}`,
      ),
    );
  };
  const left = boss.hp - Math.min(boss.hp, shown);
  return (
    <>
      <div
        ref={stage}
        className="boss-stage"
        data-boss=""
        data-hit={(hit && shown > row.seen) || undefined}
        data-beaten={row.beaten ? "" : undefined}
        style={tone(boss.turn)}
      >
        <p>{row.beaten ? "Na gut. Du hast gewonnen." : boss.line}</p>
        <BossArt id={boss.id} />
        {hit && <b aria-hidden="true">−{number(damage - row.seen)}</b>}
        <strong>{boss.name}</strong>
        <div
          role="progressbar"
          aria-label={`Leben von ${boss.name}`}
          aria-valuemin={0}
          aria-valuemax={boss.hp}
          aria-valuenow={left}
          aria-valuetext={`${number(left)} von ${number(boss.hp)}`}
        >
          <i style={{ "--share": left / boss.hp } as CSSProperties} />
        </div>
        <span>{row.beaten ? "Besiegt" : `Noch ${number(left)} von ${number(boss.hp)} Leben`}</span>
      </div>
      {row.beaten ? (
        <button type="button" className="tool-main" onClick={onLeave}>
          Nächster Gegner
        </button>
      ) : (
        <>
          <nav className="boss-ways" aria-label="Angreifen mit">
            {[
              ["pushup", "Liegestütze"],
              ["squat", "Kniebeugen"],
              ["burpee", "Burpees ×2"],
              ["plank", "Plank"],
            ].map(([id, name]) => (
              <Link
                key={id}
                to="/workout/$exerciseId"
                params={{ exerciseId: id }}
                className="tool-go"
                onClick={close}
              >
                <Dumbbell aria-hidden="true" />
                {name}
              </Link>
            ))}
          </nav>
          <button type="button" onClick={onLeave}>
            Kampf abbrechen
          </button>
        </>
      )}
      <section className="boss-team">
        <h3>Gemeinsam kämpfen</h3>
        {friends.length > 0 && (
          <Standings
            me="me"
            unit={["Treffer", "Treffer"]}
            people={[
              { id: "me", name: "Du", value: fight.own },
              ...friends.map((one) => ({ id: one.by, name: one.who, value: one.damage })),
            ].sort((a, b) => b.value - a.value)}
            own="deine Treffer"
          />
        )}
        <button type="button" className="tool-go" disabled={!ready} onClick={() => void send()}>
          <Send aria-hidden="true" />
          {friends.length || row.team ? "Neuen Stand schicken" : "Freunde dazuholen"}
        </button>
        {!row.beaten && <FriendPaste onText={paste} />}
        {note && <p role="status">{note}</p>}
        {friends.length > 0 && !row.beaten && (
          <details>
            <summary>Wer mitkämpft</summary>
            <ul className="boss-people">
              {friends.map((one) => (
                <li key={one.by}>
                  <PersonAvatar id={one.by} name={one.who} />
                  <span>{one.who}</span>
                  <RemoveButton
                    label={`Treffer von ${one.who}`}
                    onClick={() => {
                      onChange({
                        friends: friends.filter((other) => other.by !== one.by),
                        seen: Math.max(0, row.seen - one.damage),
                      });
                      offerUndo(`Treffer von ${one.who} gelöscht`, () =>
                        onChange({ friends, seen: row.seen }),
                      );
                    }}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="tool-note">
          Alo verschickt nichts von selbst. Neue Treffer zählen erst, wenn ihr euch wieder eine
          Nachricht schickt, und sie zählen auf Vertrauen.
        </p>
      </section>
      {fight.hits.length > 0 && (
        <section>
          <h3>Deine Treffer</h3>
          <ul className="tool-rows">
            {fight.hits.slice(0, 12).map((one) => (
              <li key={one.id}>
                <span>
                  <strong>{one.name}</strong>
                  <small>
                    {new Date(one.at).toLocaleString("de-DE", {
                      weekday: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </span>
                <b>−{number(one.damage)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="tool-note">
        Eine Wiederholung zählt einen Treffer, ein Burpee zwei, drei Sekunden Halten einen. Es
        zählen nur gespeicherte Trainings seit Beginn des Kampfes.
      </p>
    </>
  );
}
