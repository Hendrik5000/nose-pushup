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

/** A fixed example, never a generated answer or a real conversation. */
export function miraReplyPreferenceExample(value: unknown): {
  question: string;
  answer: string;
  languageLabel: string;
  lengthLabel: string;
} {
  const { language, length } = normalizeMiraReplyPreferences(value);
  const languageLabel = language === "en" ? "Englisch" : "Deutsch";
  const lengthLabel =
    length === "short" ? "Kurz" : length === "detailed" ? "Ausführlich" : "Standard";
  if (language === "en") {
    const short =
      "A prime number is a whole number greater than 1 with exactly two positive divisors.";
    const standard = short + " For example, 7 is prime because only 1 and 7 divide it exactly.";
    return {
      question: "What is a prime number?",
      answer:
        length === "short"
          ? short
          : length === "detailed"
            ? standard +
              " The number 8 is not prime because 2 and 4 also divide it exactly. The number 1 is not prime because it has only one positive divisor."
            : standard,
      languageLabel,
      lengthLabel,
    };
  }
  const short =
    "Eine Primzahl ist eine natürliche Zahl größer als 1 mit genau zwei positiven Teilern.";
  const standard =
    short + " Zum Beispiel ist 7 eine Primzahl, weil sie nur durch 1 und 7 teilbar ist.";
  return {
    question: "Was ist eine Primzahl?",
    answer:
      length === "short"
        ? short
        : length === "detailed"
          ? standard +
            " Die Zahl 8 ist keine Primzahl, weil sie auch durch 2 und 4 teilbar ist. Die Zahl 1 ist ebenfalls keine Primzahl, da sie nur einen positiven Teiler hat."
          : standard,
    languageLabel,
    lengthLabel,
  };
}
