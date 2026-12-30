import { useEffect, useRef, useState } from "react";
import type { LocalMessage } from "@/lib/local-chat";
import {
  partyCode,
  partyInvite,
  recentCodes,
  chainMove,
  wordChain,
  partyQuestion,
  partyVote,
  partyScore,
  questions,
  watchPrefix,
  watchTime,
} from "@/lib/nexus-party";
export type DraftAction = { draft: (text: string) => void; blocked: boolean };
function Watch({ start }: { start: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source);
    },
    [source],
  );
  return (
    <section className="grid gap-2">
      <p>
        Filmstart {new Date(start).toLocaleString("de-DE")}. Alle wählen dieselbe lokale Datei. Kein
        Upload.
      </p>
      <input
        aria-label="Lokales Video"
        type="file"
        accept="video/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) setSource(URL.createObjectURL(file));
          setStatus("");
        }}
      />
      {source && (
        <>
          <video
            ref={ref}
            controls
            playsInline
            src={source}
            className="w-full"
            onError={() => setStatus("Video kann nicht abgespielt werden.")}
          />
          <button
            type="button"
            onClick={async () => {
              const v = ref.current;
              if (!v) return;
              const at = (Date.now() - start) / 1000;
              if (at < 0) {
                setStatus("Start in " + Math.ceil(-at) + " Sekunden. Dann erneut tippen.");
                return;
              }
              if (!Number.isFinite(v.duration) || v.duration <= at) {
                setStatus("Video noch nicht geladen oder schon vorbei.");
                return;
              }
              try {
                v.currentTime = at;
                await v.play();
                setStatus("Auf Filmzeit gesprungen.");
              } catch {
                setStatus("Wiedergabe fehlgeschlagen.");
              }
            }}
          >
            Zur gemeinsamen Filmzeit springen
          </button>
        </>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
export function NexusHangout({
  messages,
  duo,
  owner,
  draft,
  blocked,
}: DraftAction & { messages: LocalMessage[]; duo: boolean; owner: string }) {
  const codes = recentCodes(messages);
  const [code, setCode] = useState(() => codes[0] ?? "");
  const [word, setWord] = useState("");
  const chain = wordChain(messages, code);
  const [round, setRound] = useState(0);
  const [start, setStart] = useState<number>();
  const times = messages
    .filter((m) => !m.edited_at)
    .map((m) => watchTime(m.content))
    .filter((t): t is number => t !== null)
    .reverse();
  const valid = partyCode.test(code);
  const question = valid ? partyQuestion(code, round) : [];
  const scores = valid ? partyScore(messages, code, round) : [];
  return (
    <details className="alo-fold">
      <summary>Hangout & Alo Party</summary>
      <div className="grid gap-3">
        <p>
          {duo
            ? "Für ein Gespräch zuerst den Anruf im Chat starten."
            : "Unterhaltet euch im Textchat."}{" "}
          Beiträge landen als Entwurf im Chat.
        </p>
        <strong>Gemeinsam schauen</strong>
        <button type="button" onClick={() => setStart(Date.now() + 5 * 60000)}>
          Filmstart in fünf Minuten planen
        </button>
        {start && (
          <button
            type="button"
            disabled={blocked}
            onClick={() => draft(watchPrefix + new Date(start).toISOString())}
          >
            Start {new Date(start).toLocaleTimeString("de-DE")} als Entwurf
          </button>
        )}
        {times.length > 0 && <Watch key={times[0]} start={times[0]} />}
        <strong>Alo Party</strong>
        {codes.map((c) => (
          <button
            type="button"
            key={c}
            aria-pressed={c === code}
            onClick={() => {
              setCode(c);
              setRound(0);
              setWord("");
            }}
          >
            Raum {c} öffnen
          </button>
        ))}
        <p>
          Errate die Mehrheit. Alle im selben Chat geben denselben Raumcode ein. Antworten sind
          sichtbar. Pro Person zählt die erste Antwort jeder Runde im geladenen Verlauf.
        </p>
        <button
          type="button"
          onClick={() => {
            setCode(crypto.randomUUID().slice(0, 6).toUpperCase());
            setRound(0);
          }}
        >
          Neuer Raumcode
        </button>
        <label>
          Raumcode (0–9, A–F)
          <input
            maxLength={6}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setRound(0);
            }}
          />
        </label>
        {valid && (
          <>
            <button type="button" disabled={blocked} onClick={() => draft(partyInvite(code))}>
              Einladung vorbereiten
            </button>
            <strong>Wortkette</strong>
            <p>
              Bildet abwechselnd Wörter mit dem letzten Buchstaben. Jedes Wort zählt einmal. Bei
              gleichzeitigen Zügen zählt der erste gültige Beitrag.
            </p>
            <p>
              {chain.words.length} Wörter · {chain.words.slice(-4).join(" → ")}
            </p>
            {chain.lastPlayer === owner ? (
              <p>Die anderen sind dran.</p>
            ) : (
              <>
                <label>
                  {chain.next ? "Weiter mit " + chain.next.toUpperCase() : "Erstes Wort"}
                  <input maxLength={18} value={word} onChange={(e) => setWord(e.target.value)} />
                </label>
                <button
                  type="button"
                  disabled={blocked || !chain.allowed(owner, word.trim().toLowerCase())}
                  onClick={() => draft(chainMove(code, word.trim()))}
                >
                  Wort vorbereiten
                </button>
              </>
            )}
            <strong>Entweder oder</strong>
            <label>
              Runde
              <select value={round} onChange={(e) => setRound(Number(e.target.value))}>
                {questions.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <p>{question[0]}</p>
            {scores.map((n, i) => (
              <button
                type="button"
                key={i}
                disabled={blocked}
                onClick={() => draft(partyVote(code, round, i))}
              >
                {question[i + 1]} · {n}
              </button>
            ))}
            <p>
              {scores[0] === scores[1]
                ? "Gleichstand"
                : "Mehrheit für " + question[scores[0] > scores[1] ? 1 : 2]}
            </p>
          </>
        )}
      </div>
    </details>
  );
}
