import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { PrivateTournamentPanel } from "@/components/PrivateTournamentPanel";
import { cases, type ActivityName } from "@/lib/mira-activities";
function useMystery({ insert, blocked }: { insert: (text: string) => void; blocked: boolean }) {
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<number[]>([]);
  const [suspect, setSuspect] = useState(0);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState("");
  const c = cases[index];
  const prompt = `Fiktives Verhör. Spiele nur ${c.people[suspect]}. ${c.story} Bekannte Fakten: ${found.map((i) => c.clues[i]).join(" ")} Antworte in der Rolle. Erfinde keine neuen Beweise und verrate keine Lösung. Frage: ${question.trim()}`;
  return (
    <>
      <label>
        Fall
        <select
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setFound([]);
            setResult("");
            setQuestion("");
            setSuspect(0);
          }}
        >
          {cases.map((entry, i) => (
            <option value={i} key={i}>
              {entry.title}
            </option>
          ))}
        </select>
      </label>
      <p>{c.story}</p>
      {c.clues.map((clue, i) =>
        found.includes(i) ? (
          <p key={i}>✓ {clue}</p>
        ) : (
          <button key={i} type="button" onClick={() => setFound([...found, i])}>
            Spur {i + 1} untersuchen
          </button>
        ),
      )}
      <label>
        Person
        <select
          value={suspect}
          onChange={(e) => {
            setSuspect(Number(e.target.value));
            setResult("");
          }}
        >
          {c.people.map((person, i) => (
            <option key={i} value={i}>
              {person}
            </option>
          ))}
        </select>
      </label>
      <label>
        Frage im Verhör
        <textarea value={question} maxLength={400} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <button type="button" disabled={blocked || !question.trim()} onClick={() => insert(prompt)}>
        Verhör im Chat vorbereiten
      </button>
      <button
        type="button"
        disabled={found.length < c.clues.length}
        onClick={() =>
          setResult(
            suspect === c.answer
              ? "Fall gelöst! " + c.why
              : "Die Spuren passen nicht. Versuch es noch einmal.",
          )
        }
      >
        Nach allen Spuren beschuldigen
      </button>
      <p role="status">{result}</p>
    </>
  );
}
export function MiraActivities({
  close,
  insert,
  blocked,
  mode,
}: {
  close: () => void;
  insert: (text: string) => void;
  blocked: boolean;
  mode: ActivityName | null;
}) {
  const mystery = useMystery({ insert, blocked });
  const [topic, setTopic] = useState("");
  return (
    <Dialog
      open={!!mode}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="alo-activities max-h-[85dvh] overflow-y-auto"
      >
        <DialogTitle>{mode}</DialogTitle>
        {mode === "Alo Connect" ? (
          <PrivateTournamentPanel />
        ) : (
          <>
            <p>
              {blocked
                ? "Beende die laufende Eingabe und leere das Textfeld und die Anhänge."
                : "Du prüfst den Entwurf vor dem Senden. Es gilt der im Chat gewählte Anbieter."}
            </p>
            {mode === "Mira Debate" && (
              <>
                <label>
                  Streitfrage
                  <textarea
                    value={topic}
                    maxLength={500}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                </label>
                <p>Ein Modell spielt beide Rollen in einer Antwort.</p>
                <button
                  type="button"
                  disabled={blocked || !topic.trim()}
                  onClick={() =>
                    insert(
                      "Debatte zu „" +
                        topic.trim() +
                        "“. Antworte als Dialog. Nia ist optimistische Erfinderin, Tom skeptischer Prüfer. Beide vertreten gegensätzliche Thesen, reagieren zweimal konkret aufeinander und nennen am Ende eine offene Frage. Trenne Fakten von Annahmen.",
                    )
                  }
                >
                  Debatte im Chat vorbereiten
                </button>
              </>
            )}
          </>
        )}
        {mode === "Mira Mysteries" && mystery}
        <DialogClose>Schließen</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
