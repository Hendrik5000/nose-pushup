import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FieldLeft } from "@/components/alo/AloLineField";
import { studioMail } from "@/lib/studio-project.functions";
import "./studio-inbox.css";

export function StudioInbox() {
  const exchange = useServerFn(studioMail);
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof exchange>>>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState<{ id: number; reply: string; review: boolean }>();
  async function load(send = false) {
    if (busy || (send && !draft?.review)) return;
    setBusy(true);
    setStatus("");
    try {
      const list = await exchange({
        data: send && draft ? { id: draft.id, reply: draft.reply, approved: true } : null,
      });
      setMessages(list);
      setDraft(undefined);
      setStatus(
        send ? "Antwort freigegeben. Der Agent kann sie jetzt abrufen." : "Postfach aktualisiert.",
      );
    } catch {
      if (!send) setMessages(undefined);
      setStatus(
        send
          ? "Freigabe nicht bestätigt. Prüfe den Text und aktualisiere das Postfach."
          : "Kein Zugriff, zu viele Anfragen oder Kanal nicht eingerichtet.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="studio-inbox" aria-label="Auftragsnachrichten">
      <header>
        <h3>Auftragsnachrichten</h3>
        <button type="button" disabled={busy || !!draft} onClick={() => load()}>
          {busy ? "Lädt …" : messages ? "Aktualisieren" : "Postfach öffnen"}
        </button>
      </header>
      <p>
        Freigegebene Assistenten wie Jarvis können hier Meldungen und Fragen zu Alo schicken.
        Antworten gehen erst nach deiner Freigabe zurück an den jeweiligen Assistenten.
      </p>
      <p role="status">{status}</p>
      {messages?.length === 0 && <p>Noch keine Auftragsnachrichten.</p>}
      {messages && (
        <p>
          Mira · Lokale Übersicht · {messages.length} Meldungen ·{" "}
          {messages.filter((m) => m.kind === "question" && !m.reply).length} offene Fragen
        </p>
      )}
      {messages?.map((m) => (
        <article key={m.id}>
          <small>
            {m.task} · {m.agent} · {new Date(m.created).toLocaleString("de-DE")}
          </small>
          <h4>
            {m.kind === "question"
              ? "Rückfrage"
              : m.kind === "preview"
                ? "Vorschau"
                : "Fortschritt"}
          </h4>
          <blockquote>
            <bdi>{m.body}</bdi>
          </blockquote>
          {m.link && (
            <a target="_blank" rel="noreferrer" href={m.link}>
              Externe Vorschau · {new URL(m.link).hostname} ↗
            </a>
          )}
          {m.reply ? (
            <p>
              Freigegeben · <bdi>{m.reply}</bdi>
            </p>
          ) : (
            m.kind === "question" &&
            (draft?.id === m.id ? (
              <div>
                {draft.review ? (
                  <>
                    <p>
                      Nur an {m.agent} für {m.task}
                    </p>
                    <blockquote>{draft.reply}</blockquote>
                    <button type="button" disabled={busy} onClick={() => load(true)}>
                      Antwort ausdrücklich freigeben
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDraft({ ...draft, review: false })}
                    >
                      Bearbeiten
                    </button>
                  </>
                ) : (
                  <>
                    <label>
                      Antwort ohne private Daten, Links oder Zugangsdaten
                      <textarea
                        autoFocus
                        maxLength={400}
                        rows={3}
                        value={draft.reply}
                        onChange={(e) => setDraft({ ...draft, reply: e.target.value })}
                      />
                    </label>
                    <FieldLeft value={draft.reply} max={400} />
                    <button
                      type="button"
                      disabled={!draft.reply.trim()}
                      onClick={() =>
                        setDraft({ ...draft, reply: draft.reply.trim(), review: true })
                      }
                    >
                      Antwort prüfen
                    </button>
                  </>
                )}
                <button type="button" disabled={busy} onClick={() => setDraft(undefined)}>
                  Abbrechen
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!!draft || busy}
                onClick={() => setDraft({ id: m.id, reply: "", review: false })}
              >
                Antwort entwerfen
              </button>
            ))
          )}
        </article>
      ))}
    </section>
  );
}
