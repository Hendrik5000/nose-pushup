/** Fixed opt-in follow-up prompts chosen locally. No provider request, no copied chat text. */
export type FollowupSuggestion = { id: string; label: string; prompt: string };
type Kind = "general" | "plan" | "compare" | "technical" | "safe";
const suggestions: Record<
  Kind,
  readonly [FollowupSuggestion, FollowupSuggestion, FollowupSuggestion]
> = {
  general: [
    {
      id: "summary",
      label: "Kurz zusammenfassen",
      prompt: "Fasse deine letzte Antwort in drei wichtigen Punkten zusammen.",
    },
    {
      id: "example",
      label: "Beispiel zeigen",
      prompt: "Zeige ein konkretes Beispiel zu deiner letzten Antwort.",
    },
    { id: "next", label: "Nächster Schritt", prompt: "Was wäre der nächste sinnvolle Schritt?" },
  ],
  plan: [
    {
      id: "steps",
      label: "Schritte konkretisieren",
      prompt:
        "Mache aus deinem Vorschlag einen übersichtlichen, umsetzbaren Schritt-für-Schritt-Plan.",
    },
    {
      id: "priority",
      label: "Prioritäten setzen",
      prompt: "Welche dieser Schritte sollte ich zuerst angehen und warum?",
    },
    {
      id: "summary",
      label: "Kurz zusammenfassen",
      prompt: "Fasse die wichtigsten Punkte kurz zusammen.",
    },
  ],
  compare: [
    {
      id: "pros",
      label: "Vor- und Nachteile",
      prompt: "Vergleiche die Vor- und Nachteile der genannten Optionen.",
    },
    {
      id: "pick",
      label: "Empfehlung begründen",
      prompt: "Welche Option würdest du empfehlen und warum?",
    },
    { id: "next", label: "Nächster Schritt", prompt: "Was wäre der nächste sinnvolle Schritt?" },
  ],
  technical: [
    {
      id: "explain",
      label: "Einfach erklären",
      prompt: "Erkläre die wichtigsten Schritte deiner letzten Antwort verständlicher.",
    },
    {
      id: "verify",
      label: "Annahmen prüfen",
      prompt: "Welche Annahmen hat deine Antwort und wie kann ich das Ergebnis prüfen?",
    },
    {
      id: "example",
      label: "Beispiel zeigen",
      prompt: "Zeige ein einfaches, nachvollziehbares Beispiel zu deiner letzten Antwort.",
    },
  ],
  safe: [
    {
      id: "safe",
      label: "Sichere Alternative",
      prompt: "Welche sichere Alternative kannst du mir anbieten?",
    },
    {
      id: "summary",
      label: "Kurz erklären",
      prompt: "Erkläre deine Einschätzung kurz und verständlich.",
    },
    { id: "help", label: "Weitere Hilfe", prompt: "Welche sinnvollen nächsten Schritte gibt es?" },
  ],
};
const english: Record<string, { label: string; prompt: string }> = {
  summary: { label: "Summarize", prompt: "Summarize your last answer in three key points." },
  example: {
    label: "Show an example",
    prompt: "Show a clear example related to your last answer.",
  },
  next: { label: "Next step", prompt: "What would be a useful next step?" },
  steps: {
    label: "Make a plan",
    prompt: "Turn your suggestion into a practical step-by-step plan.",
  },
  priority: { label: "Prioritize", prompt: "Which steps should I do first, and why?" },
  pros: {
    label: "Pros and cons",
    prompt: "Compare the advantages and disadvantages of those options.",
  },
  pick: {
    label: "Explain your recommendation",
    prompt: "Which option would you recommend, and why?",
  },
  explain: {
    label: "Explain simply",
    prompt: "Explain the most important parts of your last answer more simply.",
  },
  verify: {
    label: "Check assumptions",
    prompt: "What assumptions does your answer make, and how can I verify the result?",
  },
  safe: { label: "Safe alternative", prompt: "What safe alternative can you offer?" },
  help: { label: "Further help", prompt: "What useful next steps are available?" },
};

export function buildMiraFollowups(
  question: unknown,
  answer: unknown,
  language: "de" | "en" = "de",
): FollowupSuggestion[] {
  if (typeof answer !== "string" || answer.trim().length < 24) return [];
  const text =
    (typeof question === "string" ? question.slice(0, 2000) : "") + "\n" + answer.slice(0, 4000);
  let kind: Kind = "general";
  if (
    /(?:kann ich nicht|darf ich nicht|nicht dabei helfen|can't help|cannot assist|sichere alternative|safe alternative)/i.test(
      text,
    )
  )
    kind = "safe";
  else if (
    /(?:vergleich|vor- und nachteil|optionen|gegenüberstell|compare|pros and cons|options)/i.test(
      text,
    )
  )
    kind = "compare";
  else if (
    /(?:schritt[- ]für[- ]schritt|wochenplan|aufgabenplan|zeitplan|checkliste|roadmap|plan for|step[- ]by[- ]step|checklist)/i.test(
      text,
    )
  )
    kind = "plan";
  else if (
    /(?:```|berechnung|formel|fehlercode|debug|rechnung|calculate|formula|error code)/i.test(text)
  )
    kind = "technical";
  return suggestions[kind].map((item) =>
    language === "en" ? { id: item.id, ...english[item.id] } : { ...item },
  );
}
