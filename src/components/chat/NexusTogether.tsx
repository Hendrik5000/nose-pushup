import { useState } from "react";
import type { LocalMessage } from "@/lib/local-chat";
import { localGoalDay } from "@/lib/nexus-friend-goals";
import { replay, activities, checkIn, streak, duoEntry } from "@/lib/nexus-together";
import { NexusHangout, type DraftAction } from "./NexusHangout";
import { LocalGathering } from "./LocalGathering";
import { NexusSecretDrop } from "./NexusSecretDrop";
import { NexusBlindVote } from "./NexusBlindVote";
import "../alo-activities.css";
type Props = DraftAction & {
  messages: LocalMessage[];
  owner: string;
  peer?: string;
  conversationId?: string;
  groupConversationId?: string;
  onMedia: () => void;
  onJump: (id: string) => void;
  complete: boolean;
};
function Duo({ messages, owner, peer, draft, blocked, onMedia, onJump }: Props) {
  const [kind, setKind] = useState("Erinnerung");
  const [title, setTitle] = useState("");
  const today = localGoalDay();
  const [date, setDate] = useState(today);
  const text = ["Alo Duo", kind, date, title.trim()].join(" · ");
  if (!peer || peer === owner) return null;
  const rows = messages.filter((m) => m.user_id === owner || m.user_id === peer);
  return (
    <>
      <details className="alo-fold">
        <summary>Friend Streaks</summary>
        <p>
          Bestätigt eure Aktivität beide am selben lokalen Kalendertag. Keine Trainingswerte. Bei
          fehlenden älteren Nachrichten kann die Serie länger sein.
        </p>
        {activities.map((activity) => (
          <button
            type="button"
            className="w-full my-1"
            key={activity}
            disabled={blocked}
            onClick={() => draft(checkIn(activity))}
          >
            {activity} · {streak(rows, owner, peer, activity)} Tage · Entwurf
          </button>
        ))}
      </details>
      <details className="alo-fold">
        <summary>Duo Space</summary>
        <div className="grid gap-2">
          <p>Einträge teilen wir als lesbare Nachrichten in diesem Zweierchat.</p>
          <button type="button" onClick={onMedia}>
            Gemeinsame Fotos und Medien ansehen
          </button>
          {rows
            .filter((m) => m.attachment_url && m.attachment_type?.startsWith("image/"))
            .slice(-5)
            .reverse()
            .map((m) => (
              <button type="button" key={m.id} onClick={() => onJump(m.id)}>
                Zum Foto vom {new Date(m.created_at).toLocaleString("de-DE")}
              </button>
            ))}
          {rows.map((m) => {
            const entry = !m.edited_at && duoEntry(m.content);
            if (!entry) return null;
            const days = (Date.parse(entry.day) - Date.parse(today)) / 86400000;
            return (
              <p className="overflow-x-auto" key={m.id}>
                {entry.kind} · {entry.title} · {entry.day}{" "}
                {entry.kind === "Countdown" &&
                  (days > 0 ? "Noch " + days + " Tage" : days === 0 ? "Heute" : "Vorbei")}
              </p>
            );
          })}
          <label>
            Eintrag
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {["Erinnerung", "Ziel", "Countdown"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Was verbindet euch?
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            Datum
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button type="button" disabled={blocked || !duoEntry(text)} onClick={() => draft(text)}>
            Eintrag als Entwurf
          </button>
        </div>
      </details>
    </>
  );
}
export function NexusTogether(props: Props) {
  const now = new Date().getFullYear();
  const [year, setYear] = useState(now);
  const stats = replay(props.messages, year);
  const years = [
    ...new Set([
      now,
      now - 1,
      ...props.messages.map((m) => new Date(m.created_at).getFullYear()).filter(Number.isFinite),
    ]),
  ].sort((a, b) => b - a);
  return (
    <section className="alo-activities p-3 text-sm">
      <p>
        {props.complete
          ? "Chatverlauf"
          : "Nur geladene Nachrichten · ältere Beiträge fehlen eventuell"}
      </p>
      {props.blocked && <p>Beende zuerst deine aktuelle Eingabe im Chat.</p>}
      <NexusHangout {...props} duo={!!props.peer} />
      <details className="alo-fold">
        <summary>Nexus Replay</summary>
        <label>
          Jahr
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <p>
          {stats.total} Nachrichten · {stats.days} aktive Tage · {stats.people} Personen ·{" "}
          {stats.photos} Fotos
        </p>
        {stats.peak && (
          <p>
            Am meisten los war am {stats.peak[0]} mit {stats.peak[1]} Nachrichten.
          </p>
        )}
        {props.messages
          .filter(
            (m) =>
              new Date(m.created_at).getFullYear() === year &&
              !m.edited_at &&
              (duoEntry(m.content) || m.attachment_type?.startsWith("image/")),
          )
          .slice(-3)
          .reverse()
          .map((m) => (
            <button
              className="w-full my-1 overflow-x-auto"
              type="button"
              key={m.id}
              onClick={() => props.onJump(m.id)}
            >
              {duoEntry(m.content)?.title ?? "Foto"} ·{" "}
              {new Date(m.created_at).toLocaleDateString("de-DE")}
            </button>
          ))}
      </details>
      <Duo {...props} />
      {props.conversationId && props.peer && (
        <NexusSecretDrop
          key={props.conversationId + ":" + props.owner + ":" + props.peer}
          owner={props.owner}
          peer={props.peer}
          conversation={props.conversationId}
          draftNotice={props.draft}
          blocked={props.blocked}
        />
      )}
      {props.groupConversationId && (
        <NexusBlindVote
          owner={props.owner}
          conversation={props.groupConversationId}
          draftNotice={props.draft}
          blocked={props.blocked}
        />
      )}
      <LocalGathering includeLocalDrop={!props.conversationId || !props.peer} />
    </section>
  );
}
