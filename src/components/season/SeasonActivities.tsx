import { useState } from "react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import {
  adventUnlocked,
  eggPositions,
  normalizeSeasonProgress,
  seasonAt,
  summerMemory,
  type SeasonEvent,
} from "@/lib/season-events";

const ADVENT = [
  "Schreib heute drei Dinge auf, auf die du dich freust.",
  "Mach jemandem ein ehrliches Kompliment.",
  "Ruf eine Person an, mit der du lange nicht gesprochen hast.",
  "Gönn dir zehn Minuten ohne Bildschirm.",
  "Mach einen Spaziergang und entdecke Winterlichter.",
  "Plane eine kleine Überraschung für jemanden.",
  "Räume eine Ecke auf, die dich schon länger stört.",
  "Schreibe dein schönstes Erlebnis der Woche auf.",
  "Probiere ein neues Rätsel oder ein Minispiel.",
  "Trink in Ruhe ein warmes Getränk.",
  "Überlege dir ein Ziel für die nächsten sieben Tage.",
  "Teile eine schöne Erinnerung mit einem Freund.",
  "Hör bewusst ein Geräusch der winterlichen Umgebung.",
  "Lerne etwas Kleines, das du noch nicht wusstest.",
  "Nimm dir ein paar Minuten für deine Lieblingsbeschäftigung.",
  "Schreibe eine freundliche Nachricht als Entwurf.",
  "Mach eine Bewegungspause, die dir gut tut.",
  "Notiere eine Sache, die du dieses Jahr gelernt hast.",
  "Plane einen freien Moment nur für dich.",
  "Überlege, wem du heute etwas Gutes tun kannst.",
  "Sammle Ideen für ein gemeinsames Spiel oder einen Ausflug.",
  "Lass deinen Blick auf ein schönes Winterdetail fallen.",
  "Erinnere dich an ein Lieblingsmoment dieses Jahres.",
  "Hab einen schönen Heiligabend und gönn dir eine Pause.",
];

const QUIZ = [
  { question: "Wie viele Monate hat ein Jahr?", options: ["10", "12", "13"], correct: 1 },
  {
    question: "Welcher Monat folgt auf Dezember?",
    options: ["Februar", "November", "Januar"],
    correct: 2,
  },
  {
    question: "Wie viele Stunden hat ein gewöhnlicher Tag?",
    options: ["24", "12", "30"],
    correct: 0,
  },
  { question: "Wie viele Minuten hat eine Stunde?", options: ["30", "60", "100"], correct: 1 },
  {
    question: "Wann beginnt das neue Kalenderjahr?",
    options: ["1. Januar", "31. Januar", "24. Dezember"],
    correct: 0,
  },
];

const HALLOWEEN_QUIZ = [
  {
    question: "An welchem Datum ist Halloween?",
    options: ["31. Oktober", "24. Dezember", "1. Mai"],
    correct: 0,
  },
  {
    question: "Welches Gemüse wird oft als Laterne verwendet?",
    options: ["Gurke", "Kürbis", "Karotte"],
    correct: 1,
  },
  {
    question: "Welches Tier fliegt nachts?",
    options: ["Fledermaus", "Kaninchen", "Delfin"],
    correct: 0,
  },
  {
    question: "Welche Farbe passt typisch zu einem Halloween-Kürbis?",
    options: ["Blau", "Lila", "Orange"],
    correct: 2,
  },
  {
    question: "Was heißt „trick or treat“ ungefähr?",
    options: ["Süßes oder Saures", "Guten Morgen", "Bis bald"],
    correct: 0,
  },
];
const KINDNESS = [
  "Mach jemandem ein ehrliches Kompliment.",
  "Plane eine kleine nette Geste.",
  "Frag jemanden, wie es ihm geht.",
  "Nimm dir bewusst Zeit für eine Person.",
  "Schreib eine freundliche Nachricht als Entwurf.",
  "Hilf jemandem bei einer kleinen Aufgabe.",
  "Bedanke dich für etwas Schönes.",
  "Tu dir selbst etwas Gutes.",
  "Erinnere dich an ein gemeinsames Highlight.",
];
const COMMUNITY = [
  "Überlege dir ein gemeinsames Spiel mit Freunden.",
  "Plane eine freiwillige gemeinsame Aktivität.",
  "Sammle eine Idee für Alo, die anderen helfen könnte.",
  "Frag einen Freund, wie sein Tag war.",
  "Teile eine schöne Erinnerung, wenn du möchtest.",
  "Hilf jemandem bei einer kleinen Sache.",
  "Nimm dir Zeit für Menschen, die dir wichtig sind.",
];

const storageKey = (owner: string, event: SeasonEvent) =>
  scopedStorageKey(`alo-season-progress-${event.key}`, owner);

function limit(event: SeasonEvent) {
  switch (event.id) {
    case "easter":
      return 16;
    case "christmas":
      return ADVENT.length;
    case "summer":
      return 12;
    case "valentine":
      return KINDNESS.length;
    case "community":
      return COMMUNITY.length;
    case "halloween":
      return HALLOWEEN_QUIZ.length;
    case "new-year":
      return QUIZ.length;
  }
}

function read(owner: string | null, event: SeasonEvent): number[] {
  try {
    if (!owner || getAloOwner() !== owner) return [];
    return normalizeSeasonProgress(
      JSON.parse(localStorage.getItem(storageKey(owner, event)) ?? "[]"),
      limit(event),
    );
  } catch {
    return [];
  }
}

export function SeasonActivities({
  event,
  now,
  owner,
  epoch,
}: {
  event: SeasonEvent;
  now: number;
  owner: string | null;
  epoch: number;
}) {
  const [progress, setProgress] = useState(() => read(owner, event));
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [fireworks, setFireworks] = useState(0);
  const [flipped, setFlipped] = useState<number[]>([]);

  const save = (update: (current: number[]) => number[]) => {
    if (
      !owner ||
      getAloOwner() !== owner ||
      getAloOwnerEpoch() !== epoch ||
      seasonAt(Date.now())?.key !== event.key
    ) {
      setMessage("Dieses Event ist nicht mehr für das aktuelle Konto verfügbar.");
      return false;
    }
    try {
      // Merge an already opened card or egg from another tab, without awarding any XP.
      const current = read(owner, event);
      const next = normalizeSeasonProgress(update(current), limit(event));
      localStorage.setItem(storageKey(owner, event), JSON.stringify(next));
      setProgress(next);
      setMessage("");
      return true;
    } catch {
      setMessage("Der Fortschritt konnte nicht gespeichert werden.");
      return false;
    }
  };

  const mark = (...indices: number[]) => save((current) => [...current, ...progress, ...indices]);
  const toggle = (index: number) =>
    save((current) =>
      current.includes(index) ? current.filter((value) => value !== index) : [...current, index],
    );

  if (!owner)
    return <p className="text-sm text-muted-foreground">Melde dich an, um mitzuspielen.</p>;
  const eggs = eggPositions(event.year);
  const found = progress.filter((index) => eggs.includes(index)).length;
  const unlocked = adventUnlocked(now, event);
  const quiz = event.id === "halloween" ? HALLOWEEN_QUIZ : QUIZ;
  const questionIndex = quiz.findIndex((_, index) => !progress.includes(index));
  const question = quiz[questionIndex];
  const challenges = event.id === "valentine" ? KINDNESS : COMMUNITY;
  const memory = summerMemory(event.year);

  return (
    <section className="space-y-3">
      {event.id === "easter" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Eiersuche</h3>
            <p className="text-sm tabular-nums" role="status">
              {found}/6 gefunden
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Entdecke sechs versteckte Eier in den 16 Feldern.
          </p>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 16 }, (_, index) => {
              const revealed = progress.includes(index);
              const egg = eggs.includes(index);
              return (
                <button
                  key={index}
                  type="button"
                  disabled={revealed}
                  aria-label={`Feld ${index + 1}${revealed ? (egg ? ": Ei gefunden" : ": leer") : ""}`}
                  onClick={() => mark(index)}
                  className="aspect-square min-h-11 rounded-xl border border-border bg-muted text-xl text-foreground hover:bg-accent disabled:opacity-70"
                >
                  {revealed ? (egg ? "🥚" : "·") : "🌿"}
                </button>
              );
            })}
          </div>
          {found === 6 && (
            <p role="status" className="rounded-xl bg-muted p-3 font-semibold">
              Alle Eier gefunden! 🐣 Event-Abzeichen: Eierjäger
            </p>
          )}
        </>
      )}
      {event.id === "christmas" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Adventskalender</h3>
            <p role="status" className="text-sm tabular-nums">
              {progress.filter((i) => i < unlocked).length}/24 geöffnet
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Jeden Tag öffnet sich ein neues Türchen. Frühere bleiben bis zum Eventende zugänglich.
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {ADVENT.map((_, index) => (
              <button
                key={index}
                type="button"
                disabled={index >= unlocked}
                aria-label={`Türchen ${index + 1}${index >= unlocked ? ", noch geschlossen" : progress.includes(index) ? ", geöffnet" : ""}`}
                onClick={() => {
                  if (index < adventUnlocked(Date.now(), event) && mark(index)) setSelected(index);
                }}
                className="min-h-12 rounded-lg border border-border bg-muted font-semibold text-foreground hover:bg-accent disabled:opacity-45"
              >
                {index + 1}
                {progress.includes(index) && index < unlocked ? " ✓" : ""}
              </button>
            ))}
          </div>
          {unlocked === 24 && progress.length === 24 && (
            <p role="status" className="rounded-xl bg-muted p-3 font-semibold">
              🎁 Event-Abzeichen: Adventsheld
            </p>
          )}
          {selected !== null && selected < unlocked && (
            <div className="rounded-xl border border-border bg-muted p-3">
              <h4 className="font-semibold">Türchen {selected + 1}</h4>
              <p className="mt-1 text-sm">{ADVENT[selected]}</p>
            </div>
          )}
        </>
      )}
      {(event.id === "new-year" || event.id === "halloween") && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">
              {event.id === "halloween" ? "Spukquiz" : "Neujahrsquiz"}
            </h3>
            <p className="text-sm tabular-nums" role="status">
              {progress.length}/{quiz.length} gelöst
            </p>
          </div>
          {question ? (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p className="font-medium">{question.question}</p>
              {question.options.map((option, index) => (
                <button
                  type="button"
                  key={option}
                  className="block min-h-11 w-full rounded-lg bg-muted px-3 text-left hover:bg-accent"
                  onClick={() => {
                    if (index === question.correct) {
                      if (mark(questionIndex)) setMessage("Richtig! ✨");
                    } else setMessage("Nicht ganz, versuch es noch einmal.");
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          ) : (
            <p role="status" className="rounded-xl bg-muted p-3 font-semibold">
              Alle Fragen gelöst! 🎉 Event-Abzeichen:{" "}
              {event.id === "halloween" ? "Spukmeister" : "Jahresstarter"}
            </p>
          )}
          {event.id === "new-year" && (
            <button
              type="button"
              onClick={() => setFireworks((previous) => previous + 1)}
              className="min-h-11 w-full rounded-xl border border-border bg-muted px-3 font-medium hover:bg-accent"
            >
              🎆 Feuerwerk starten
            </button>
          )}
          {event.id === "new-year" && fireworks > 0 && (
            <p
              key={fireworks}
              aria-hidden="true"
              className="text-center text-3xl motion-safe:animate-[bounce_0.8s_ease-in-out_3]"
            >
              🎆✨🎇✨🎆
            </p>
          )}
        </>
      )}
      {(event.id === "valentine" || event.id === "community") && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">
              {event.id === "valentine" ? "Freundlichkeits-Bingo" : "Alo gemeinsam"}
            </h3>
            <p role="status" className="text-sm tabular-nums">
              {progress.length}/{challenges.length} erledigt
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Freiwillige Ideen für den Alltag. Markiere nur, was du selbst erledigt hast.
          </p>
          <div className="space-y-2">
            {challenges.map((challenge, index) => (
              <button
                key={challenge}
                type="button"
                aria-pressed={progress.includes(index)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-muted p-3 text-left text-sm hover:bg-accent"
                onClick={() => toggle(index)}
              >
                <span aria-hidden="true">{progress.includes(index) ? "✓" : "○"}</span>
                {challenge}
              </button>
            ))}
          </div>
          {progress.length === challenges.length && (
            <p role="status" className="rounded-xl bg-muted p-3 font-semibold">
              Event-Abzeichen: {event.id === "valentine" ? "Herz aus Gold" : "Teamgeist"} ✨
            </p>
          )}
        </>
      )}
      {event.id === "summer" && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Sommer-Memory</h3>
            <p role="status" className="text-sm tabular-nums">
              {Math.floor(progress.length / 2)}/6 Paare
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Drehe zwei Karten um und merke dir ihre Motive. Finde alle sechs Paare.
          </p>
          <div className="grid grid-cols-4 gap-2">
            {memory.map((motif, index) => {
              const matched = progress.includes(index);
              const visible = matched || flipped.includes(index);
              return (
                <button
                  key={index}
                  type="button"
                  disabled={matched}
                  aria-label={`Karte ${index + 1}, ${visible ? motif : "verdeckt"}${matched ? ", gefunden" : ""}`}
                  className="aspect-square min-h-11 rounded-xl border border-border bg-muted text-xl hover:bg-accent disabled:opacity-70"
                  onClick={() => {
                    if (flipped.includes(index)) return;
                    if (flipped.length !== 1) {
                      setFlipped([index]);
                      setMessage("");
                    } else {
                      const first = flipped[0];
                      if (memory[first] === motif && mark(first, index)) {
                        setFlipped([]);
                        setMessage("Paar gefunden!");
                      } else {
                        setFlipped([first, index]);
                        if (memory[first] !== motif)
                          setMessage("Kein Paar. Wähle eine neue Karte.");
                      }
                    }
                  }}
                >
                  {visible ? motif : "❔"}
                </button>
              );
            })}
          </div>
          {progress.length === memory.length && (
            <p role="status" className="rounded-xl bg-muted p-3 font-semibold">
              Alle Paare gefunden! Event-Abzeichen: Sonnensucher ☀️
            </p>
          )}
        </>
      )}
      {message && (
        <p role="status" className="text-sm text-foreground">
          {message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Spielfortschritt bleibt in diesem Konto auf diesem Gerät. Keine XP-Vergabe.
      </p>
    </section>
  );
}
