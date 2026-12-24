export type MiraReplyPreferences = {
  length: "standard" | "short" | "detailed";
  language: "de" | "en";
};

export const DEFAULT_MIRA_REPLY_PREFERENCES: MiraReplyPreferences = {
  length: "standard",
  language: "de",
};

/** Only fixed choices are accepted, never free-form instructions. */
export function normalizeMiraReplyPreferences(value: unknown): MiraReplyPreferences {
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    length: input.length === "short" || input.length === "detailed" ? input.length : "standard",
    language: input.language === "en" ? "en" : "de",
  };
}

export function miraReplyPreferenceInstruction(value: unknown): string {
  const prefs = normalizeMiraReplyPreferences(value);
  return [
    prefs.language === "en"
      ? "Für diese normale Chatantwort ist Englisch die ausdrücklich ausgewählte Antwortsprache und hat Vorrang vor der deutschen Standardsprache."
      : "",
    prefs.length === "short"
      ? "Bevorzuge eine kurze Antwort, ohne notwendige Erklärungen oder Sicherheitsinformationen auszulassen."
      : prefs.length === "detailed"
        ? "Bevorzuge eine ausführliche, klar strukturierte Antwort mit relevanten Erklärungen."
        : "",
  ]
    .filter(Boolean)
    .join(" ");
}
