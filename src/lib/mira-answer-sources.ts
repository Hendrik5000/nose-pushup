/** What went to the provider with one question, in the words of the source settings. */
export function miraAnswerSources(used: {
  training: boolean;
  rooms: number;
  notes: boolean;
  web: boolean;
  files: number;
}): string[] {
  return [
    "deine Frage und dieser Chat",
    used.training && "Training & Gesundheit",
    used.rooms > 0 && `${used.rooms} Nexus-${used.rooms === 1 ? "Raum" : "Räume"}`,
    used.notes && "gemerkte Notizen",
    used.web && "Websuche",
    used.files > 0 && `${used.files} ${used.files === 1 ? "Anhang" : "Anhänge"}`,
  ].filter((name): name is string => !!name);
}
