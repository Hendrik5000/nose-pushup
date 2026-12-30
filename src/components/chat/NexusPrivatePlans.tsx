import { useState } from "react";
import { LineField } from "@/components/alo/AloLineField";
import { getAloOwner, getAloOwnerEpoch, putAlo, readRecords } from "@/lib/alo-store";
import { calendarDate, saveCalendarEntry } from "@/lib/alo-calendar";
import { privatePlans, planTask, planTraining, planReply } from "@/lib/nexus-private-plans";
import type { LocalMessage } from "@/lib/local-chat";
export function NexusPrivatePlans({
  messages,
  conversationId,
  owner,
  peer,
  submit,
  pending,
  busy,
}: {
  messages: LocalMessage[];
  conversationId: string;
  owner: string;
  peer: string;
  submit: (value: string) => Promise<void>;
  pending: readonly string[];
  busy: boolean;
}) {
  const [epoch] = useState(getAloOwnerEpoch);
  const [source, select] = useState("");
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const { plans, sources } = privatePlans(messages, conversationId, owner, peer);
  const slot = new Date(date);
  const time = (d: Date) =>
    String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  const training = date === calendarDate(slot) + "T" + time(slot) ? planTraining(slot, name) : null;
  const task = sources.some((s) => s.id === source) ? planTask(source) : null;
  function send(content: string | null, preview: string) {
    if (
      content &&
      !busy &&
      !pending.includes(content) &&
      window.confirm(preview + "\nIm aktuellen Direktchat senden?")
    )
      void submit(content);
  }
  return (
    <details className="alo-fold space-y-2">
      <summary>Training vereinbaren oder Aufgabe zuweisen</summary>
      <p className="text-xs">
        Nur in diesem Chat. Erst nach Zusage kann der Termin oder die eigene Aufgabe gespeichert
        werden. Angezeigt werden geladene Nachrichten.
      </p>
      <label className="block">
        Training
        <LineField
          className="alo-input w-full"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          placeholder="z. B. Lauf am See"
        />
      </label>
      <label className="block">
        Ortszeit
        <input
          className="alo-input w-full"
          type="datetime-local"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="alo-btn"
        disabled={!training || busy || pending.includes(training)}
        onClick={() => send(training, name + " · " + slot.toLocaleString("de-DE"))}
      >
        Training vorschlagen
      </button>
      <label className="block">
        Kurze Nachricht als Aufgabe
        <select
          className="w-full bg-background"
          value={source}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Nachricht wählen</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.content}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="alo-btn"
        disabled={!task || busy || pending.includes(task)}
        onClick={() =>
          send(task, "Dem Gegenüber zuweisen: " + sources.find((s) => s.id === source)?.content)
        }
      >
        Aufgabe zuweisen
      </button>
      {plans.map((p) => (
        <article key={p.id} className="space-y-1 break-words border-t py-2">
          <strong>
            {p.at
              ? p.at.toLocaleString("de-DE")
              : p.mine
                ? "Aufgabe für dein Gegenüber"
                : "Aufgabe für dich"}{" "}
            · {p.title}
          </strong>
          <p>{p.accepted === null ? "Antwort offen" : p.accepted ? "Angenommen" : "Abgelehnt"}</p>
          {!p.mine &&
            p.accepted === null &&
            [true, false].map((accept) => (
              <button
                className="alo-btn"
                key={String(accept)}
                type="button"
                disabled={
                  busy ||
                  pending.some((x) => x === planReply(p.id, true) || x === planReply(p.id, false))
                }
                onClick={() =>
                  send(planReply(p.id, accept), (accept ? "Annehmen: " : "Ablehnen: ") + p.title)
                }
              >
                {accept ? "Annehmen" : "Ablehnen"}
              </button>
            ))}
          {p.accepted && (p.at || !p.mine) && (
            <button
              className="alo-btn"
              type="button"
              onClick={() => {
                if (getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return;
                try {
                  if (p.at)
                    saveCalendarEntry(owner, epoch, {
                      title: p.title,
                      date: calendarDate(p.at),
                      time: time(p.at),
                      category: "training",
                    });
                  else {
                    const id = "dm-task:" + p.id;
                    if (readRecords(owner).some((r) => r.id === id)) {
                      setStatus("Bereits übernommen.");
                      return;
                    }
                    putAlo("task", { title: p.title, done: false }, id, owner);
                  }
                  setStatus("Gespeichert.");
                } catch {
                  setStatus("Speichern fehlgeschlagen.");
                }
              }}
            >
              {p.at ? "In meinen Kalender" : "In meine Aufgaben"}
            </button>
          )}
        </article>
      ))}
      <p role="status">{status}</p>
    </details>
  );
}
