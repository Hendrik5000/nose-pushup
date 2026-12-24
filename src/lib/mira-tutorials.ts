/** Verbindet Miras "Zeig mir wie"-Fragen mit den gefuehrten Alo-Touren. Keine Automatik. */

import { ALL_TUTORIALS, type Tutorial } from "./tutorials";

/** Globales Event, mit dem die Mira-Tour-Karte eine Tour im Overlay startet. */
export const MIRA_TUTORIAL_EVENT = "alo-tutorial-start";

const HOW_CUES = [
  "wie ",
  "zeig mir",
  "hilf mir",
  "wo finde ich",
  "wo geht",
  "funktioniert",
  "erklaer",
  "anleitung",
  "mach ich das",
  "bekomme ich das",
] as const;

const TOUR_KEYWORDS: Record<string, readonly string[]> = {
  library: ["dock", "app-bibliothek", "appbibliothek", "app-ordner"],
  tasks: ["aufgabe", "erinnerung", "tagesuebersicht"],
  mira: ["mira", "assistentin", "ki-chat", "sprachmodus"],
  nexus: ["nexus", "chat", "freunde", "nachricht", "postfach"],
  health: ["health", "gesundheit", "schlaf", "gewicht", "schritte", "wasser", "vitalwert"],
  sports: ["sport", "training", "workout", "fitness", "uebung", "gym", "studio", "plan"],
  football: ["fussball", "liga", "spielplan", "tabelle", "ergebnis", "team"],
  games: ["spiele", "schach", "chess", "arcade", "neon"],
  marketplace: [
    "marketplace",
    "store",
    "app installieren",
    "apps entdecken",
    "katalog",
    "app erstellen",
    "eigene app",
    "erstelle",
  ],
  browser: ["browser", "internet", "webseite", "surfen", "tab"],
  settings: ["einstellung", "profil", "konto", "design", "theme", "benachrichtigung"],
};

export function normalizeMiraQuestionText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

/**
 * Findet hoechstens eine Tour fuer eine "Zeig mir wie"-Frage.
 * Gibt null zurueck, wenn die Frage keine Anleitung ist oder keine Tour passt.
 */
export function matchMiraTutorialQuestion(question: unknown): Tutorial | null {
  const text = normalizeMiraQuestionText(question);
  if (text.length < 4) return null;
  const isHowTo = HOW_CUES.some((cue) => text.includes(cue));
  if (!isHowTo) return null;
  let best: Tutorial | null = null;
  let bestScore = 0;
  for (const tutorial of ALL_TUTORIALS) {
    const keywords = TOUR_KEYWORDS[tutorial.id] ?? [];
    const score = keywords.filter((keyword) => text.includes(keyword)).length;
    if (score > bestScore) {
      best = tutorial;
      bestScore = score;
    }
  }
  return best;
}

/** Ehrliche Textantwort mit den Tour-Schritten; die Tour startet nur per Klick. */
export function buildMiraTutorialReply(tutorial: Tutorial): string {
  const lines = [tutorial.title + ": " + tutorial.description, ""];
  tutorial.steps.forEach((step, index) => {
    lines.push(index + 1 + ". " + step.title + ": " + step.text);
  });
  lines.push("");
  lines.push(
    "Die Tour startet erst, wenn du auf Tour starten tippst. Du kannst sie jederzeit mit Ueberspringen beenden.",
  );
  return lines.join("\n").slice(0, 4000);
}

/** Kompaktes, sicheres Label fuer das Aktivitaetsprotokoll. */
export function formatMiraTourActivityLabel(tutorial: Tutorial): string {
  return ("Tour: " + tutorial.title).slice(0, 120);
}
