type WorkspaceTool = { id: string; label: string; description: string };

// Only aliases for the six existing local directory entries; no dynamic search or data access.
const aliases: Record<string, string> = {
  today: "heute tagesplan aufgaben",
  search: "suche finden überall",
  capture: "notiz link anhang ablage erfassen",
  collections: "sammlung ordner ablage ordnen",
  shortcuts: "kurzbefehl shortcut schnellzugriff",
  privacy: "datenfreigabe privatsphäre synchronisieren berechtigungen datenschutz",
};

function normalize(value: string, transliterate = false) {
  const lower = value.normalize("NFC").toLocaleLowerCase("de-DE").replace(/ß/g, "ss");
  const expanded = transliterate
    ? lower.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    : lower;
  return expanded.normalize("NFD").replace(/\p{M}/gu, "");
}

export function matchesWorkspaceTool(tool: WorkspaceTool, query: string): boolean {
  const words = query.slice(0, 120).trim().split(/\s+/).filter(Boolean);
  const text = [
    tool.label,
    tool.description,
    Object.hasOwn(aliases, tool.id) ? aliases[tool.id] : "",
  ].join(" ");
  const folded = normalize(text);
  const transliterated = normalize(text, true);
  return words.every(
    (word) => folded.includes(normalize(word)) || transliterated.includes(normalize(word, true)),
  );
}
