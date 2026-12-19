import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { getAloOwner } from "@/lib/alo-store";
import { browserGta6Storage, GTA6_PROGRESS_STORAGE_KEY } from "@/lib/gta6-progress";
import { parseGta6Import } from "@/lib/gta6-import";
import { answerGta6Question } from "@/lib/gta6-assistant";
import { GTA6_GAME_FACTS } from "@/lib/gta6-catalog";
import { places, searchPlaces } from "@/lib/gta6-places";
import { PlaceExplorer } from "@/components/gta/PlaceExplorer";
import { MiraActions } from "./MiraActions";
import "./MiraLocal.css";

export type LocalMode = "gta" | "actions";
export function localIntent(text: string): LocalMode | null {
  if (/\b(dunkelmodus|hellmodus|dark mode|light mode)\b|notiz.*aufgabe|aufgabe.*notiz/i.test(text))
    return "actions";
  if (
    /\b(gta\s*(vi|6)?|leonida|vice city|grassrivers|port gellhorn|mount kalaga)\b/i.test(text) ||
    places.some((p) => text.toLowerCase().includes(p.name.toLowerCase()))
  )
    return "gta";
  return null;
}

export function MiraLocal({
  userId,
  question,
  mode,
  close,
}: {
  userId: string;
  question: string;
  mode: LocalMode;
  close: () => void;
}) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const subject = question.replace(/\bgta\s*(vi|6)?\b/gi, "").trim();
  const hit = subject ? searchPlaces(subject).matches : [];
  function readProgress(query: string) {
    setReply("");
    setError("");
    try {
      if (getAloOwner() !== userId) throw new Error();
      const storage = browserGta6Storage(userId);
      const raw = storage?.getItem(GTA6_PROGRESS_STORAGE_KEY);
      if (!storage || storage.blocked?.()) throw new Error();
      if (!raw) {
        setError("Noch kein Spielstand auf diesem Gerät. Öffne zuerst den Hub.");
        return;
      }
      const answer = answerGta6Question(parseGta6Import(raw), query);
      setReply(answer.answer || "Für diesen Hinweis liegt kein gesicherter Beleg vor.");
    } catch {
      setError("Spielstand nicht lesbar. Prüfe Konto, Daten und Browserspeicher.");
    }
  }
  return (
    <section className="studio-local" aria-label="Mira lokal">
      <header>
        <strong>{mode === "gta" ? "Mira · GTA VI" : "Mira · Alo"}</strong>
        <button type="button" onClick={close}>
          Zurück zum Chat
        </button>
      </header>
      {question && <p className="local-question">{question}</p>}
      {mode === "actions" ? (
        <MiraActions userId={userId} question={question} />
      ) : (
        <>
          <p>
            Frage hier im Chat nach Orten oder deinem Fortschritt. Dieser Modus arbeitet lokal und
            sendet nichts an KI-Anbieter.
          </p>
          {question && !hit.length && (
            <p>
              {/lucia|jason|hauptfigur|charakter/i.test(question)
                ? GTA6_GAME_FACTS.protagonists
                : /schauplatz|spielt/i.test(question)
                  ? GTA6_GAME_FACTS.setting
                  : "Zu dieser Frage habe ich keinen eindeutigen Ortstreffer. Für persönliche Angaben kannst du deinen Spielstand einmalig freigeben."}{" "}
              <a href={GTA6_GAME_FACTS.officialSiteUrl} target="_blank" rel="noreferrer">
                Rockstar Games ↗
              </a>
            </p>
          )}
          <div className="local-grant">
            <button type="button" onClick={() => readProgress(question || "Überblick")}>
              Spielstand einmalig lesen
            </button>
            <Link to="/gta6">Zum Hub</Link>
          </div>
          {error && <p role="alert">{error}</p>}
          {reply && (
            <p role="status" className="local-reply">
              {reply}
            </p>
          )}
          <PlaceExplorer initialQuery={hit.length ? subject : ""} inMira />
        </>
      )}
    </section>
  );
}
