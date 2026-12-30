import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bot, Check, Copy, Play, RotateCcw, Share2, Smartphone, Trophy } from "lucide-react";
import { CountUp } from "@/components/alo/CountUp";
import { battleLead, battleTime, battleVerdict } from "@/lib/battle-view";
import { OUTCOME_LABEL, type BattleOutcome } from "@/lib/battle-result";
import { BattleSign } from "./BattleParts";
import { PersonAvatar } from "./PersonAvatar";
import "./battle-arena.css";

export type Fighter = { id: string; name: string; picture?: string | null; bot?: boolean };

function Face({ fighter }: { fighter: Fighter | null }) {
  if (fighter && !fighter.bot) return <PersonAvatar {...fighter} />;
  return (
    <span className="arena-face" aria-hidden="true">
      {fighter ? <Bot /> : "?"}
    </span>
  );
}

/** The two sides of a battle, me first. Nobody there yet is a question mark. */
function Sides({
  me,
  opponent,
  children,
}: {
  me: Fighter;
  opponent: Fighter | null;
  children?: (side: "me" | "them") => ReactNode;
}) {
  return (
    <div className="arena-sides">
      <div data-side="me">
        <Face fighter={me} />
        <strong>Du</strong>
        {children?.("me")}
      </div>
      <span className="arena-versus" aria-hidden="true">
        VS
      </span>
      <div data-side="them" data-empty={opponent ? undefined : ""}>
        <Face fighter={opponent} />
        <strong>{opponent?.name ?? "Noch niemand"}</strong>
        {children?.("them")}
      </div>
    </div>
  );
}

/** Who pulls harder. Nobody has done anything yet: the middle. */
function Balance({ mine, theirs }: { mine: number; theirs: number }) {
  const share = mine + theirs ? (100 * mine) / (mine + theirs) : 50;
  return (
    <div className="arena-balance" aria-hidden="true">
      <span data-fill style={{ inlineSize: `${share}%` }} />
    </div>
  );
}

export function WaitingRoom({
  me,
  opponent,
  format,
  code,
  host,
  starting,
  error,
  onStart,
}: {
  me: Fighter;
  opponent: Fighter | null;
  format: string;
  code: string;
  host: boolean;
  starting: boolean;
  error: string | null;
  onStart: () => void;
}) {
  const [note, setNote] = useState("");
  const inviteUrl = () => `${window.location.origin}/battle?code=${encodeURIComponent(code)}`;
  const copy = async (link = false) => {
    try {
      await navigator.clipboard.writeText(link ? inviteUrl() : code);
      setNote(link ? "Link kopiert." : "Code kopiert.");
    } catch {
      setNote("Kopieren nicht möglich. Tippe den Code bitte ab.");
    }
  };
  const share = async () => {
    const text = `Fordere mich in Alo heraus! Battle-Code: ${code}`;
    const url = inviteUrl();
    if (typeof navigator.share !== "function") return copy(true);
    try {
      await navigator.share({ text, url });
    } catch {
      // Cancelled by the person.
    }
  };
  return (
    <div className="arena-waiting">
      <section className="arena-card" aria-label="Wer dabei ist">
        <Sides me={me} opponent={opponent} />
        <p className="arena-format">{format}</p>
        <p role="status">
          {!opponent
            ? "Sobald jemand den Code eingibt, geht es los."
            : host
              ? `${opponent.name} ist bereit.`
              : "Ihr seid komplett. Dein Gegner gibt den Startschuss."}
        </p>
        {host && opponent && (
          <button type="button" className="arena-main" disabled={starting} onClick={onStart}>
            <Play aria-hidden="true" /> {starting ? "Geht gleich los …" : "Battle starten"}
          </button>
        )}
        {error && (
          <p role="alert" className="arena-error">
            {error}
          </p>
        )}
      </section>
      <div className="arena-beside">
        {!opponent && (
          <section className="arena-card arena-code" aria-labelledby="arena-code">
            <h2 id="arena-code">Battle-Code</h2>
            <p className="arena-letters">{code}</p>
            <div className="arena-actions">
              <button type="button" className="arena-main" onClick={() => void share()}>
                <Share2 aria-hidden="true" /> Code teilen
              </button>
              <button type="button" aria-label="Code kopieren" onClick={() => void copy()}>
                {note === "Code kopiert." ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </button>
            </div>
            <p role="status" className="arena-note">
              {note || "Der geteilte Link trägt den Code schon ein."}
            </p>
          </section>
        )}
        <section className="arena-card arena-how">
          <Smartphone aria-hidden="true" />
          <div>
            <h2>So wird gezählt</h2>
            <p>
              Leg das Handy unter dein Gesicht. Bei jeder Liegestütze berührst du mit der Nase den
              Bildschirm.
            </p>
          </div>
        </section>
        <div className="arena-actions">
          <Link to="/battle">Anderes Battle wählen</Link>
        </div>
      </div>
    </div>
  );
}

export function Fight({
  me,
  opponent,
  mine,
  theirs,
  countdown,
  seconds,
  duration,
  target,
  playing,
  finishing,
  offline,
  onTap,
}: {
  me: Fighter;
  opponent: Fighter | null;
  mine: number;
  theirs: number;
  /** 3, 2, 1, 0 and then nothing. */
  countdown: number | null;
  seconds: number;
  duration: number;
  /** Set when the first to reach it wins. */
  target: number | null;
  playing: boolean;
  finishing: boolean;
  offline: boolean;
  onTap: () => void;
}) {
  const share = target ? Math.min(1, mine / target) : Math.min(1, seconds / duration);
  const lead = mine === theirs ? "level" : mine > theirs ? "ahead" : "behind";
  const counting = countdown === null && !finishing;
  return (
    // The nose does not aim: the whole field counts, not only the ring.
    <section
      className="arena-fight"
      aria-label="Live-Stand"
      data-lead={lead}
      onPointerDown={playing ? onTap : undefined}
    >
      <Sides me={me} opponent={opponent}>
        {(side) => {
          const count = side === "me" ? mine : theirs;
          return (
            <b key={count} className="arena-score">
              {count}
            </b>
          );
        }}
      </Sides>
      <Balance mine={mine} theirs={theirs} />
      <button
        type="button"
        className="arena-ring"
        disabled={!playing}
        data-last={(counting && seconds <= 10) || undefined}
        style={{ "--share": share } as CSSProperties}
        onKeyDown={(event) => {
          // A key that is held down is one repetition, not many.
          if (event.repeat) event.preventDefault();
        }}
        onClick={(event) => {
          // A finger or a nose was counted when it came down.
          if (event.detail === 0) onTap();
        }}
      >
        {playing && <span className="sr-only">Wiederholung zählen: </span>}
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" />
          <circle cx="50" cy="50" r="46" pathLength="1" />
        </svg>
        {countdown !== null ? (
          <span className="arena-count" key={`start-${countdown}`} data-start="">
            {countdown === 0 ? "GO!" : countdown}
          </span>
        ) : (
          <span className="arena-count" key={mine}>
            {mine}
          </span>
        )}
        <small>
          {countdown !== null
            ? "Gleich geht es los"
            : finishing
              ? "Ergebnis wird ausgewertet …"
              : target
                ? `von ${target}`
                : playing
                  ? "Tippe mit der Nase"
                  : "Du schaust zu"}
        </small>
      </button>
      <div className="arena-foot">
        <strong className="arena-time" aria-label={`Noch ${seconds} Sekunden`} role="timer">
          {battleTime(seconds)}
        </strong>
        <span className="arena-lead">{battleLead(mine, theirs)}</span>
      </div>
      {offline && (
        <p role="alert" className="arena-error">
          Keine Verbindung. Gerade wird nicht gezählt.
        </p>
      )}
    </section>
  );
}

export function FightResult({
  me,
  opponent,
  outcome,
  mine,
  theirs,
  format,
  perMinute,
  rematching,
  error,
  onRematch,
}: {
  me: Fighter;
  opponent: Fighter | null;
  outcome: BattleOutcome;
  mine: number;
  theirs: number;
  format: string;
  /** Unknown when the battle ended before its time. */
  perMinute: number | null;
  rematching: boolean;
  error: string | null;
  onRematch: () => void;
}) {
  const most = Math.max(mine, theirs, 1);
  return (
    <div className="arena-result" data-outcome={outcome}>
      <section className="arena-card" aria-labelledby="arena-outcome">
        <div className="arena-verdict">
          <BattleSign result={outcome} />
          <h2 id="arena-outcome">{OUTCOME_LABEL[outcome]}</h2>
          <p>{battleVerdict(mine, theirs)}</p>
        </div>
        <Sides me={me} opponent={opponent}>
          {(side) => {
            const count = side === "me" ? mine : theirs;
            return (
              <span className="arena-column" style={{ "--height": count / most } as CSSProperties}>
                <b>
                  <CountUp value={count} />
                </b>
              </span>
            );
          }}
        </Sides>
        <ul className="arena-facts">
          <li>{format}</li>
          {perMinute !== null && <li>{perMinute.toLocaleString("de-DE")} pro Minute</li>}
        </ul>
      </section>
      <div className="arena-beside">
        {error && (
          <p role="alert" className="arena-error">
            {error}
          </p>
        )}
        <button type="button" className="arena-main" disabled={rematching} onClick={onRematch}>
          <RotateCcw aria-hidden="true" /> {rematching ? "Wird vorbereitet …" : "Revanche"}
        </button>
        <div className="arena-actions">
          <Link to="/battle">Neues Battle</Link>
          <Link to="/battle-league">
            <Trophy aria-hidden="true" /> Zur Liga
          </Link>
        </div>
      </div>
    </div>
  );
}
