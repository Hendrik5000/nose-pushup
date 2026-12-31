import { ALO_TOOLS, type AloToolId } from "./alo-tools";
import { rankAloSearch } from "./alo-search-ranking";
import type { AloWorkspaceToolId } from "./home-app-menus";
import { validateMiraActionCard, type MiraActionCard } from "./mira-action-cards";
import { BPM } from "./training-tools";

/** Something the search does itself instead of only showing where it is. */
export type SearchCommand = { id: string; label: string } & (
  | { kind: "save"; card: MiraActionCard; done: string }
  | { kind: "tool"; tool: AloToolId; start?: string }
  | { kind: "mode"; mode: "light" | "dark" }
  | { kind: "tab"; tab: AloWorkspaceToolId }
  | { kind: "page"; to: "/training" | "/chat" | "/alarm" }
  | { kind: "mira"; text: string }
);

const CATALOGUE: (SearchCommand & { words: string })[] = [
  {
    id: "light",
    label: "Hell stellen",
    words: "modus design weiß tag",
    kind: "mode",
    mode: "light",
  },
  {
    id: "dark",
    label: "Dunkel stellen",
    words: "modus design schwarz nacht dunkelmodus",
    kind: "mode",
    mode: "dark",
  },
  {
    id: "training",
    label: "Training starten",
    words: "workout sport üben",
    kind: "page",
    to: "/training",
  },
  {
    id: "chat",
    label: "Nachricht schreiben",
    words: "neue chat nexus freund schreiben",
    kind: "page",
    to: "/chat",
  },
  { id: "alarm", label: "Wecker stellen", words: "aufstehen klingeln", kind: "page", to: "/alarm" },
  {
    id: "capture",
    label: "Etwas notieren",
    words: "neue notiz schreiben merken ablage",
    kind: "tab",
    tab: "capture",
  },
  {
    id: "today",
    label: "Aufgaben ansehen",
    words: "heute todo termine kalender neue aufgabe",
    kind: "tab",
    tab: "today",
  },
  ...(Object.keys(ALO_TOOLS) as AloToolId[]).map((tool) => ({
    id: `tool-${tool}`,
    label: `${ALO_TOOLS[tool].name} öffnen`,
    words: ALO_TOOLS[tool].words,
    kind: "tool" as const,
    tool,
  })),
];

const number = (value: string) => Number(value.replace(",", "."));

/** Short German orders with a value in them. Each is shown in full before anything happens. */
function spoken(text: string): SearchCommand[] {
  const save = (id: string, label: string, done: string, card: object): SearchCommand[] => {
    const valid = validateMiraActionCard({ schemaVersion: 1, ...card });
    return valid ? [{ id, label, done, kind: "save", card: valid }] : [];
  };
  let match = /^(?:neue\s+)?(?:aufgabe|to-?do|erinnere mich an)[:\s]+(.{2,200})$/i.exec(text);
  if (match) {
    const title = match[1].trim();
    return save("say-task", `Aufgabe „${title}“ anlegen`, "Aufgabe gespeichert.", {
      type: "createAloEntry",
      kind: "task",
      title,
      text: title,
    });
  }
  match = /^(?:kaufen?|einkaufen|einkaufsliste)[:\s]+(.{2,200})$/i.exec(text);
  if (match) {
    const items = match[1]
      .split(/\s*,\s*|\s+und\s+/i)
      .map((item) => item.trim())
      .filter(Boolean);
    return save(
      "say-shopping",
      `${items.join(", ")} auf die Einkaufsliste setzen`,
      "Steht auf der Einkaufsliste.",
      { type: "addShopping", items },
    );
  }
  match =
    /^(?:wasser\s+)?(\d+(?:[.,]\d+)?)\s*(ml|l|liter)(?:\s+wasser)?$/i.exec(text) ??
    /^wasser\s+(\d+)()$/i.exec(text);
  if (match) {
    const waterMl = Math.round(number(match[1]) * (/^l/i.test(match[2]) ? 1000 : 1));
    return save(
      "say-water",
      `${waterMl} ml Wasser eintragen`,
      `${waterMl} ml Wasser eingetragen.`,
      {
        type: "logHealth",
        waterMl,
      },
    );
  }
  match = /^wecker\s+(?:auf\s+|um\s+)?(\d{1,2})(?:[:.](\d{2}))?(?:\s*uhr)?$/i.exec(text);
  if (match) {
    const time = `${match[1].padStart(2, "0")}:${match[2] ?? "00"}`;
    return save("say-alarm", `Wecker auf ${time} Uhr stellen`, `Wecker auf ${time} Uhr gestellt.`, {
      type: "setAlarm",
      enabled: true,
      time,
    });
  }
  match = /^(?:metronom|takt|tempo)\s+(\d{2,3})(?:\s*bpm)?$/i.exec(text);
  if (match && Number(match[1]) >= BPM.min && Number(match[1]) <= BPM.max)
    return [
      {
        id: "say-metronome",
        label: `Metronom mit ${match[1]} Schlägen öffnen`,
        kind: "tool",
        tool: "metronome",
        start: match[1],
      },
    ];
  return [];
}

/** What can be done with this input, the clearest first; asking Mira always stays possible. */
export function searchCommands(query: string): SearchCommand[] {
  const text = query.trim().replace(/\s+/g, " ");
  if (text.length < 2) return [];
  const found = rankAloSearch(
    CATALOGUE.map((command) => ({
      command,
      title: command.label,
      text: command.words,
      source: "",
    })),
    text,
  ).map(({ command: { words: _words, ...command } }) => command as SearchCommand);
  return [
    ...spoken(text),
    ...found.slice(0, 3),
    { id: "mira", label: `Mira fragen: „${text}“`, kind: "mira", text },
  ];
}
