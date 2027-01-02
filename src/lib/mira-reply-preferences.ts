export type MiraReplyPreferences = {
  length: "standard" | "short" | "detailed";
  language: "de" | "en";
  address?: "informal" | "formal" | "neutral";
  tone?: "friendly" | "focused" | "professional";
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
    ...(input.address === "informal" || input.address === "formal" || input.address === "neutral"
      ? { address: input.address }
      : {}),
    ...(input.tone === "friendly" || input.tone === "focused" || input.tone === "professional"
      ? { tone: input.tone }
      : {}),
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
    prefs.address === "informal"
      ? "Sprich den Nutzer in passenden deutschen Antworten mit du an."
      : prefs.address === "formal"
        ? "Sprich den Nutzer in passenden deutschen Antworten mit Sie an; verwende in anderen Sprachen eine höfliche Anrede."
        : prefs.address === "neutral"
          ? "Formuliere nach Möglichkeit ohne direkte Anrede."
          : "",
    prefs.tone === "friendly"
      ? "Bevorzuge einen freundlichen, warmen Ton ohne leere Floskeln."
      : prefs.tone === "focused"
        ? "Bevorzuge einen sachlichen, direkten Ton."
        : prefs.tone === "professional"
          ? "Bevorzuge einen professionellen, ruhigen Ton."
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
  addressLabel: string;
  toneLabel: string;
} {
  const { language, length, address, tone } = normalizeMiraReplyPreferences(value);
  const addressLabel =
    address === "informal"
      ? "Du"
      : address === "formal"
        ? "Sie"
        : address === "neutral"
          ? "Neutral"
          : "Standardansprache";
  const toneLabel =
    tone === "friendly"
      ? "Freundlich"
      : tone === "focused"
        ? "Direkt"
        : tone === "professional"
          ? "Professionell"
          : "Standardton";
  const decorate = (answer: string) => {
    const tonePrefix =
      language === "en"
        ? tone === "friendly"
          ? "Gladly! "
          : tone === "focused"
            ? "In brief: "
            : tone === "professional"
              ? "Definition: "
              : ""
        : tone === "friendly"
          ? "Gern! "
          : tone === "focused"
            ? "Kurz gesagt: "
            : tone === "professional"
              ? "Definition: "
              : "";
    const addressPrefix =
      language === "en"
        ? address === "informal"
          ? "You can remember this: "
          : address === "formal"
            ? "Please note: "
            : address === "neutral"
              ? "The key idea: "
              : ""
        : address === "informal"
          ? "Du kannst dir merken: "
          : address === "formal"
            ? "Sie können sich merken: "
            : address === "neutral"
              ? "Wichtig ist: "
              : "";
    return tonePrefix + addressPrefix + answer;
  };
  const languageLabel = language === "en" ? "Englisch" : "Deutsch";
  const lengthLabel =
    length === "short" ? "Kurz" : length === "detailed" ? "Ausführlich" : "Standard";
  if (language === "en") {
    const short =
      "A prime number is a whole number greater than 1 with exactly two positive divisors.";
    const standard = short + " For example, 7 is prime because only 1 and 7 divide it exactly.";
    return {
      question: "What is a prime number?",
      answer: decorate(
        length === "short"
          ? short
          : length === "detailed"
            ? standard +
              " The number 8 is not prime because 2 and 4 also divide it exactly. The number 1 is not prime because it has only one positive divisor."
            : standard,
      ),
      languageLabel,
      lengthLabel,
      addressLabel,
      toneLabel,
    };
  }
  const short =
    "Eine Primzahl ist eine natürliche Zahl größer als 1 mit genau zwei positiven Teilern.";
  const standard =
    short + " Zum Beispiel ist 7 eine Primzahl, weil sie nur durch 1 und 7 teilbar ist.";
  return {
    question: "Was ist eine Primzahl?",
    answer: decorate(
      length === "short"
        ? short
        : length === "detailed"
          ? standard +
            " Die Zahl 8 ist keine Primzahl, weil sie auch durch 2 und 4 teilbar ist. Die Zahl 1 ist ebenfalls keine Primzahl, da sie nur einen positiven Teiler hat."
          : standard,
    ),
    languageLabel,
    lengthLabel,
    addressLabel,
    toneLabel,
  };
}

// Strict stored-account shape. Do not silently normalize malformed cloud values.
export function isMiraReplyPreferences(value: unknown): value is MiraReplyPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return (
    Object.keys(input).every((key) => ["length", "language", "address", "tone"].includes(key)) &&
    ["standard", "short", "detailed"].some((x) => input.length === x) &&
    ["de", "en"].some((x) => input.language === x) &&
    (input.address === undefined ||
      ["informal", "formal", "neutral"].some((x) => input.address === x)) &&
    (input.tone === undefined ||
      ["friendly", "focused", "professional"].some((x) => input.tone === x))
  );
}
