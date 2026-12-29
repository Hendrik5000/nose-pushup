export type MiraVoiceOption = Pick<SpeechSynthesisVoice, "lang">;

export type MiraSpeechSettings = {
  lang: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: MiraVoiceOption | null;
};

/** Remove common Markdown decoration so the device voice reads the answer naturally. */
export function prepareMiraSpeechText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/https?:\/\/\S+/g, "Link")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Match the selected reply language, falling back to the device default for that language. */
export function getMiraSpeechSettings(
  voices: readonly MiraVoiceOption[],
  language: "de" | "en" = "de",
): MiraSpeechSettings {
  const lang = language === "en" ? "en-US" : "de-DE";
  const voice =
    voices.find((candidate) => candidate.lang.toLowerCase() === lang.toLowerCase()) ??
    voices.find((candidate) => candidate.lang.toLowerCase().split("-")[0] === language) ??
    null;
  return { lang, rate: 0.9, pitch: 0.98, volume: 0.92, voice };
}
