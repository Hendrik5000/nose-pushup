import { useState } from "react";
import { connectPlan, invitation } from "@/lib/alo-connect";
import { ContentActions } from "@/components/alo/ContentActions";
export function AloConnect({
  owner,
  apply,
  challenge,
  setChallenge,
  name,
  players,
}: {
  owner: string;
  apply: (name: string) => void;
  challenge: string;
  setChallenge: (s: string) => void;
  name: string;
  players: string[];
}) {
  const [sentence, setSentence] = useState("");

  const [status, setStatus] = useState("");
  const text = invitation(name, players, challenge);
  return (
    <section className="grid gap-2 text-sm">
      <label>
        Alo Connect · Welche Runde planst du?
        <textarea
          className="w-full rounded-xl border bg-background p-3"
          rows={4}
          maxLength={300}
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="Samstag Schachturnier mit Freunden. Der Verlierer macht zehn Liegestütze."
        />
      </label>
      <button
        type="button"
        className="min-h-11 rounded-xl border"
        onClick={() => {
          const plan = connectPlan(sentence);
          if (!plan) {
            setStatus("Nenne Schach, Tischtennis, Badminton, Kicker oder Darts.");
            return;
          }
          apply(plan.name);
          setChallenge(plan.challenge);
          setStatus(
            "Prüfe Termin und freiwillige Aufgabe. Ergänze unten die Namen für die Paarungen.",
          );
        }}
      >
        Plan lokal entwerfen
      </button>
      <label>
        Freiwillige Aufgabe
        <textarea
          rows={2}
          className="min-h-11 w-full rounded-xl border bg-background px-3"
          value={challenge}
          maxLength={120}
          onChange={(e) => setChallenge(e.target.value)}
        />
      </label>
      {text && (
        <>
          <p className="whitespace-pre-line overflow-x-auto">{text}</p>
          <button
            className="min-h-11 rounded-xl border"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setStatus("Kopiert. In Nexus einfügen und dort senden.");
              } catch {
                setStatus("Bitte Einladung oben markieren und kopieren.");
              }
            }}
          >
            Einladung mit Namen kopieren
          </button>
          <ContentActions
            userId={owner}
            text={text}
            title="Turniereinladung"
            source="Alo Connect"
            triggerLabel="Einladung als Nexus-Entwurf"
            draftOnly
          />
        </>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
