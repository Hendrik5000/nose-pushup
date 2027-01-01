import { MiraMark } from "@/components/mira/MiraMark";
import { LineField } from "@/components/alo/AloLineField";
import { useEffect, useRef } from "react";
import { ArrowUp, Square, X } from "lucide-react";

export type BrowserMiraMessage = { role: "user" | "ai"; text: string };
export type MiraActivityEntry = { id: string; text: string; at: number };

/** Mira neben der Seite: fragen, zusammenfassen lassen, Befehle geben. */
export function BrowserMiraPanel({
  hasPage,
  messages,
  miraActivity,
  input,
  loading,
  onInput,
  onAsk,
  onCancel,
  onClose,
}: {
  hasPage: boolean;
  messages: BrowserMiraMessage[];
  miraActivity: MiraActivityEntry[];
  input: string;
  loading: boolean;
  onInput: (text: string) => void;
  onAsk: (prompt?: string) => void;
  onCancel: () => void;
  onClose: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a promise here, which React would take for a clean-up.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, loading]);
  const ideas = hasPage
    ? ["Fasse diese Seite kurz zusammen.", "Was ist hier das Wichtigste?"]
    : ["Suche nach Krafttraining", "Öffne Tagesschau"];

  return (
    <aside className="alo-browser-agent" aria-label="Mira im Browser">
      <header className="alo-browser-panel-head">
        <h2>
          <MiraMark /> Mira
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="alo-browser-icon"
          aria-label="Mira schließen"
        >
          <X aria-hidden="true" />
        </button>
      </header>
      {miraActivity.length > 0 && (
        <details className="alo-browser-agent-log">
          <summary>
            <span>Was Mira macht</span>
            <small>{miraActivity[0].text}</small>
          </summary>
          <ul>
            {miraActivity.map((entry) => (
              <li key={entry.id}>
                <time>
                  {new Date(entry.at).toLocaleTimeString("de-DE", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                {entry.text}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="alo-browser-agent-chat" role="log" aria-label="Gespräch mit Mira">
        {messages.map((message, index) => (
          <p key={index} data-role={message.role}>
            {message.text}
          </p>
        ))}
        {loading && (
          <p role="status" className="alo-browser-agent-busy">
            <span aria-hidden="true" /> Mira arbeitet …
          </p>
        )}
        <div ref={end} />
      </div>
      {!loading && (
        <div className="alo-browser-agent-ideas" role="group" aria-label="Vorschläge für Mira">
          {ideas.map((idea) => (
            <button key={idea} type="button" onClick={() => onAsk(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <form
        className="alo-browser-agent-form"
        onSubmit={(event) => {
          event.preventDefault();
          onAsk();
        }}
      >
        <LineField
          value={input}
          onChange={(event) => onInput(event.target.value)}
          aria-label="Mira-Befehl oder Frage"
          placeholder="Frage oder Befehl"
          autoComplete="off"
          enterKeyHint="send"
        />
        {loading ? (
          <button type="button" onClick={onCancel} aria-label="Stoppen">
            <Square aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} aria-label="Senden">
            <ArrowUp aria-hidden="true" />
          </button>
        )}
      </form>
    </aside>
  );
}
