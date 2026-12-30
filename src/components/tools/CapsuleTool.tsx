import { useState } from "react";
import { LockKeyhole, MailOpen } from "lucide-react";
import { celebrate } from "@/lib/alo-alive";
import { calendarDate } from "@/lib/alo-calendar";
import type { CapsuleRow } from "@/lib/alo-lists";
import { capsuleDate, capsuleState, CAPSULE_TIMES } from "@/lib/capsule";
import { feedbackSuccess } from "@/lib/feedback";
import { Choice, RemoveButton, shortDate, type ToolProps } from "./ToolKit";
import { useAloList } from "./use-alo-list";
import "./capsule.css";

type Time = (typeof CAPSULE_TIMES)[number][0];

export function CapsuleTool({ userId }: ToolProps) {
  const list = useAloList("capsule", userId);
  const today = calendarDate();
  const [text, setText] = useState("");
  const [time, setTime] = useState<Time>("year");
  const [own, setOwn] = useState("");
  const [reading, setReading] = useState<string | null>(null);
  const opens = time === "own" ? own : capsuleDate(time, today);
  const letter = list.rows.find((row) => row.id === reading);
  if (letter) return <Letter row={letter} back={() => setReading(null)} />;
  const rows = [...list.rows].sort((a, b) => a.opens.localeCompare(b.opens));
  return (
    <>
      {rows.length > 0 && (
        <ul className="capsules" aria-label="Deine Zeitkapseln">
          {rows.map((row) => {
            const state = capsuleState(row, today);
            const name = `Kapsel vom ${shortDate(row.written, true)}`;
            return (
              <li key={row.id} data-state={state.id}>
                {state.id === "waiting" ? (
                  <div>
                    <LockKeyhole aria-hidden="true" />
                    <span>
                      <strong>{state.text}</strong>
                      <small>öffnet am {shortDate(row.opens, true)}</small>
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(event) => {
                      if (state.id === "ready") {
                        if (!list.change(row.id, { opened: today })) return;
                        celebrate(event.currentTarget);
                        feedbackSuccess();
                      }
                      setReading(row.id);
                    }}
                  >
                    <MailOpen aria-hidden="true" />
                    <span>
                      <strong>{state.text}</strong>
                      <small>geschrieben am {shortDate(row.written, true)}</small>
                    </span>
                  </button>
                )}
                <RemoveButton label={name} onClick={() => list.remove([row.id], "Zeitkapsel")} />
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="tool-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!list.add({ text: text.trim(), written: today, opens, opened: "" })) return;
          feedbackSuccess();
          setText("");
          setOwn("");
        }}
      >
        <label className="tool-field">
          Was soll dein späteres Ich wissen?
          <textarea
            required
            rows={4}
            maxLength={4000}
            value={text}
            placeholder="Hey, weißt du noch …"
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <Choice
          label="Wann geht sie auf?"
          value={time}
          options={CAPSULE_TIMES}
          onChange={setTime}
        />
        {time === "own" && (
          <label className="tool-field">
            Tag
            <input
              required
              type="date"
              min={capsuleDate("day", today)}
              value={own}
              onChange={(event) => setOwn(event.target.value)}
            />
          </label>
        )}
        <button type="submit" className="tool-main" disabled={!text.trim() || opens <= today}>
          Verschließen
        </button>
      </form>
      {list.error && <p role="alert">{list.error}</p>}
      <p className="tool-note">
        Bis zu ihrem Tag bleibt die Nachricht verschlossen. Sie liegt nur auf diesem Gerät. Wer die
        Daten des Browsers löscht, löscht auch sie.
      </p>
    </>
  );
}

function Letter({ row, back }: { row: CapsuleRow; back: () => void }) {
  return (
    <>
      <article className="capsule-letter">
        <small>{shortDate(row.written, true)}</small>
        <p>{row.text}</p>
        <span>Dein früheres Ich</span>
      </article>
      <button type="button" className="tool-main" onClick={back}>
        Zurück zu den Kapseln
      </button>
    </>
  );
}
