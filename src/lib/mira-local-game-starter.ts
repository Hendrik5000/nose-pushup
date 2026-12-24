import {
  MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION,
  validateMarketplaceAuthoredManifest,
  type MarketplaceAuthoredManifest,
} from "./marketplace-authoring";

export const MIRA_LOCAL_GAME_STARTER_PROMPT = "Erstelle ein kostenloses Offline-Quizspiel";

/** A deliberately requested generic game gets a real offline starter, not guessed game code.
 * Specific game requests and negations remain in the regular authoring flow.
 */
export function buildLocalMiraGameStarter(text: string): MarketplaceAuthoredManifest | null {
  const request = text.normalize("NFC").trim();
  if (
    request !== MIRA_LOCAL_GAME_STARTER_PROMPT &&
    !/^(?:mira[,:]\s*)?(?:bitte\s+)?(?:erstelle|baue|mach(?:e)?|entwickle)(?:\s+mir)?\s+ein\s+(?:neues\s+)?(?:spiel|quiz(?:spiel)?)[.!]?$/iu.test(
      request,
    )
  )
    return null;
  return validateMarketplaceAuthoredManifest({
    schemaVersion: MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION,
    name: "Wissensduell",
    description:
      "Spielbare kostenlose Quiz-Startvorlage. Fünf Fragen, Punkte und kurze Erklärungen.",
    icon: "game",
    blocks: [],
    game: {
      type: "quiz",
      title: "Wissensduell",
      instructions: "Wähle die richtige Antwort. Für jede richtige Antwort gibt es einen Punkt.",
      questions: [
        {
          prompt: "Wie viel ist 7 mal 8?",
          choices: ["48", "54", "56", "64"],
          correctIndex: 2,
          explanation: "7 × 8 ergibt 56.",
        },
        {
          prompt: "Welcher Planet ist als Roter Planet bekannt?",
          choices: ["Venus", "Mars", "Jupiter", "Neptun"],
          correctIndex: 1,
          explanation: "Das Eisenoxid auf der Oberfläche lässt den Mars rötlich erscheinen.",
        },
        {
          prompt: "Wie viele Seiten hat ein Sechseck?",
          choices: ["4", "5", "7", "6"],
          correctIndex: 3,
          explanation: "Ein Sechseck hat sechs Seiten.",
        },
        {
          prompt: "Was misst man in Kilometern?",
          choices: ["Entfernung", "Zeit", "Temperatur", "Masse"],
          correctIndex: 0,
          explanation: "Kilometer sind eine Einheit für Entfernungen.",
        },
        {
          prompt: "Wie viel sind 25 Prozent von 80?",
          choices: ["10", "15", "20", "25"],
          correctIndex: 2,
          explanation: "Ein Viertel von 80 ist 20.",
        },
      ],
      completionMessage:
        "Gut gespielt! Starte das Quiz erneut oder bitte Mira um ein eigenes Thema.",
    },
  });
}
