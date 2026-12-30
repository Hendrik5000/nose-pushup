import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Dumbbell, LockKeyhole } from "lucide-react";
import { LoadProblem } from "@/components/alo/LoadProblem";
import { useWorkoutRows } from "@/hooks/useWorkoutRows";
import { celebrate } from "@/lib/alo-alive";
import { bossFight, bossOf, BOSSES, openBosses, type BossRow } from "@/lib/boss";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import type { HistoryWorkout } from "@/lib/workout-history";
import { BossArt } from "./BossArt";
import type { ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";
import "./boss.css";

const tone = (turn: number) => ({ "--boss-turn": turn }) as CSSProperties;
const number = (value: number) => value.toLocaleString("de-DE");

export function BossTool({ userId, close }: ToolProps) {
  const list = useAloList("boss", userId);
  const { rows, retry } = useWorkoutRows(userId, 366);
  const [won, setWon] = useState<string | null>(null);
  const running = list.rows.find((row) => !row.beaten || row.id === won);
  if (running)
    return rows === "failed" ? (
      <LoadProblem onRetry={retry}>Deine Treffer sind gerade nicht lesbar.</LoadProblem>
    ) : (
      <Fight
        key={running.id}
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
        }}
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
      {list.error && <p role="alert">{list.error}</p>}
    </>
  );
}

function Fight({
  row,
  rows,
  close,
  onChange,
  onLeave,
}: {
  row: BossRow;
  rows: HistoryWorkout[] | null;
  close: () => void;
  onChange: (values: Partial<BossRow>) => void;
  onLeave: () => void;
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
