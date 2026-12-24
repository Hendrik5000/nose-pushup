import type { MarketplaceAuthoredManifest } from "./marketplace-authoring";

const normalized = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");

/** Deterministic structural review, not a claim that the resulting app was browser-tested. */
export function reviewMarketplaceDraft(manifest: MarketplaceAuthoredManifest) {
  const localInteractions =
    manifest.blocks.filter((block) =>
      [
        "checklist",
        "timer",
        "entry-log",
        "memory-game",
        "reflex-game",
        "maze-game",
        "connect-game",
        "calculator",
      ].includes(block.type),
    ).length + (manifest.game ? 1 : 0);
  const links = manifest.blocks.filter((block) => block.type === "action").length;
  const warnings: string[] = [];
  if (localInteractions === 0 && links === 0)
    warnings.push("Nur statischer Inhalt; keine bedienbare App-Funktion.");
  if (localInteractions === 0 && links > 0)
    warnings.push("Öffnet vorhandene Alo-Bereiche; kein eigener interaktiver Ablauf.");
  const textBlocks = manifest.blocks.filter(
    (block) => block.type === "paragraph" || block.type === "list",
  );
  if (textBlocks.length > 3 && localInteractions > 0)
    warnings.push(
      "Viel Text vor oder zwischen Funktionen. Inhalte kürzen und Wichtiges zuerst zeigen.",
    );
  const quiz = manifest.game;
  if (quiz) {
    const questions = quiz.questions.map((question) => normalized(question.prompt));
    if (new Set(questions).size !== questions.length)
      warnings.push("Das Quiz enthält wiederholte Fragen. Unterschiedliche Fragen ergänzen.");
    const positions = new Set(quiz.questions.map((question) => question.correctIndex));
    if (positions.size === 1)
      warnings.push("Alle richtigen Quizantworten stehen an derselben Position.");
  }
  return { localInteractions, links, warnings };
}
