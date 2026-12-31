import { useState } from "react";

function Drop() {
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [phase, setPhase] = useState<"draft" | "locked" | "open">("draft");
  const [status, setStatus] = useState("");
  const time = Date.parse(date);
  return (
    <details className="alo-fold">
      <summary>Secret Drop · lokal</summary>
      <p>
        Nur zum Weiterreichen dieses Geräts. Die Uhrzeit sperrt nur die Anzeige. Kein sicherer
        Schutz, kein Versand. Beim Schließen der Chatinfo verfällt der Inhalt.
      </p>
      {phase === "draft" ? (
        <>
          <label>
            Nachricht
            <textarea
              maxLength={500}
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <label>
            Öffnen ab
            <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!text.trim() || !Number.isFinite(time)}
            onClick={() => {
              if (time <= Date.now()) {
                setStatus("Wähle einen Zeitpunkt in der Zukunft.");
                return;
              }
              setStatus("");
              setPhase("locked");
            }}
          >
            Lokal verdecken
          </button>
        </>
      ) : (
        <>
          {phase === "locked" ? (
            <button
              type="button"
              onClick={() => {
                if (Date.now() < time) {
                  setStatus("Noch zu früh.");
                  return;
                }
                setStatus("");
                setPhase("open");
              }}
            >
              Ab {new Date(time).toLocaleString("de-DE")} öffnen
            </button>
          ) : (
            <p>{text}</p>
          )}
          <button
            type="button"
            onClick={() => {
              setStatus("");
              setPhase("draft");
              setText("");
              setDate("");
            }}
          >
            Inhalt verwerfen
          </button>
        </>
      )}
      <p role="status">{status}</p>
    </details>
  );
}
function BlindVote() {
  const [question, setQuestion] = useState("");
  const [count, setCount] = useState(3);
  const [phase, setPhase] = useState<"draft" | "pass" | "vote" | "done">("draft");
  const [votes, setVotes] = useState([0, 0]);
  const total = votes[0] + votes[1];
  return (
    <details className="alo-fold">
      <summary>Blind Vote · lokal</summary>
      <p>
        Reicht ein Gerät herum. Nur Summen, keine Namen. Keine Kontrolle auf Mehrfachstimmen.
        Schließen der Chatinfo löscht die Runde.
      </p>
      {phase === "draft" ? (
        <>
          <label>
            Ja-oder-Nein-Frage
            <input maxLength={160} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </label>
          <label>
            Personen
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {Array.from({ length: 18 }, (_, i) => (
                <option key={i}>{i + 3}</option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!question.trim()} onClick={() => setPhase("pass")}>
            Abstimmung starten
          </button>
        </>
      ) : (
        <>
          <p>{question}</p>
          {phase === "pass" && (
            <button type="button" onClick={() => setPhase("vote")}>
              Gerät weitergeben · Person {total + 1} ist bereit
            </button>
          )}
          {phase === "vote" &&
            ["Ja", "Nein"].map((label, i) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  setVotes(votes.map((n, j) => n + Number(i === j)));
                  setPhase(total + 1 === count ? "done" : "pass");
                }}
              >
                {label}
              </button>
            ))}
          {phase === "done" && (
            <>
              <p>
                Ja {votes[0]} · Nein {votes[1]}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuestion("");
                  setVotes([0, 0]);
                  setPhase("draft");
                }}
              >
                Neue Runde
              </button>
            </>
          )}
        </>
      )}
    </details>
  );
}
export function LocalGathering({ includeLocalDrop = true }: { includeLocalDrop?: boolean }) {
  return (
    <>
      {includeLocalDrop && <Drop />}
      <BlindVote />
    </>
  );
}
