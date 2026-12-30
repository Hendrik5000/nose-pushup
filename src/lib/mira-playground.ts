import type { MarketplaceAuthoredManifest } from "@/lib/marketplace-authoring";
import { MIRA_LOCAL_APP_TEMPLATE_EXAMPLE } from "@/lib/mira-local-app-template";
import { MIRA_LOCAL_GAME_STARTER_PROMPT } from "@/lib/mira-local-game-starter";

export type PlaygroundKind = "App" | "Spiel";

/** Every building block a Mira app can really contain, in plain words. */
export const PLAYGROUND_PART_LABELS = {
  heading: "Überschrift",
  paragraph: "Text",
  list: "Liste",
  stats: "Zahlen",
  checklist: "Checkliste",
  "entry-log": "Einträge",
  timer: "Timer",
  calculator: "Rechner",
  quiz: "Quiz",
  "memory-game": "Memory",
  "reflex-game": "Reaktion",
  "maze-game": "Labyrinth",
  "connect-game": "Vier gewinnt",
  action: "Alo-Knopf",
} as const;
export type PlaygroundPart = keyof typeof PLAYGROUND_PART_LABELS;

export const PLAYGROUND_GOAL_LIMIT = 1500;

/** The three things that really happen while an app is made. The page reports them in these words. */
export const PLAYGROUND_STEPS = [
  { progress: "App-Erstellung wird vorbereitet …", label: "Vorbereiten" },
  { progress: "Mira erstellt den App-Entwurf …", label: "Entwerfen" },
  { progress: "App-Entwurf wird geprüft …", label: "Prüfen" },
] as const;

export function playgroundStepIndex(progress: string | null): number {
  return PLAYGROUND_STEPS.findIndex((step) => step.progress === progress);
}

const KEYWORDS: readonly (readonly [PlaygroundPart, RegExp])[] = [
  ["memory-game", /\b(?:memory|merkspiel|kartenpaar\p{L}*|paare?\s+finden)\b/iu],
  ["maze-game", /labyrinth|irrgarten|\bmaze\b/iu],
  ["connect-game", /(?:vier|4)\s*gewinnt|tic[\s-]?tac[\s-]?toe|drei\s+in\s+einer\s+reihe/iu],
  [
    "reflex-game",
    /reaktion\p{L}*|reflex\p{L}*|\bantipp\p{L}*|\bfang(?:e|en|spiel)?\b|\btreffen\b/iu,
  ],
  ["quiz", /\bquiz\p{L}*|\p{L}*quiz\b|\bfragen?\b|vokabel\p{L}*|\brate\p{L}*|\blern\p{L}*spiel/iu],
  ["timer", /timer|countdown|stoppuhr|\bminuten?\b|\bsekunden?\b|pomodoro|\bfokus\p{L}*/iu],
  ["calculator", /rechner|berechn\p{L}*|umrechn\p{L}*|prozent|teilen|\bbmi\b|kalorien\p{L}*/iu],
  [
    "checklist",
    /checklist\p{L}*|abhak\p{L}*|to-?dos?\b|aufgaben?\b|packlist\p{L}*|routine\p{L}*/iu,
  ],
  [
    "entry-log",
    /tagebuch|protokoll\p{L}*|tracker|journal|\btrack\p{L}*|festhalt\p{L}*|eintrag\p{L}*|einträge|ausgaben|haushaltsbuch|notier\p{L}*|zähl\p{L}*/iu,
  ],
  ["stats", /\bziele?\b|tagesziel|übersicht|statistik\p{L}*|punkte\p{L}*|fortschritt|zahlen/iu],
  ["list", /\bliste\b|rezept\p{L}*|ideen|tipps|sammlung/iu],
];

/**
 * A rough sketch from the words someone typed, so the phone shows something that fits while
 * they write. It never claims to be the result; the finished app comes from the manifest.
 */
export function sketchPlaygroundParts(goal: string, kind: PlaygroundKind): PlaygroundPart[] {
  const games: readonly PlaygroundPart[] = [
    "quiz",
    "memory-game",
    "reflex-game",
    "maze-game",
    "connect-game",
  ];
  const found: PlaygroundPart[] = KEYWORDS.filter(([, pattern]) => pattern.test(goal)).map(
    ([part]) => part,
  );
  // One app has room for one game, and a game belongs right under its title.
  const game: PlaygroundPart | undefined =
    found.find((part) => games.includes(part)) ?? (kind === "Spiel" ? "quiz" : undefined);
  const rest = found.filter((part) => !games.includes(part));
  const sketch = (...middle: PlaygroundPart[]): PlaygroundPart[] => ["heading", ...middle];
  if (game) return sketch(game, ...rest).slice(0, 4);
  if (rest.length === 0) return sketch("paragraph", "checklist");
  if (rest.length === 1) return sketch(...rest, rest[0] === "stats" ? "checklist" : "stats");
  return sketch(...rest).slice(0, 4);
}

/** What the finished app really contains, each kind once and in the order it appears. */
export function playgroundPartsOf(manifest: MarketplaceAuthoredManifest): PlaygroundPart[] {
  const parts = manifest.blocks.flatMap((block): PlaygroundPart[] =>
    block.type === "divider" ? [] : [block.type],
  );
  if (manifest.game) parts.push("quiz");
  return [...new Set(parts)];
}

/** The parts worth naming to someone: what the app does, not that it has a title. */
export function playgroundHighlightsOf(manifest: MarketplaceAuthoredManifest): PlaygroundPart[] {
  const parts = playgroundPartsOf(manifest);
  const useful = parts.filter((part) => part !== "heading" && part !== "paragraph");
  return useful.length ? useful : parts;
}

export type PlaygroundIdea = Readonly<{ label: string; goal: string }>;
export const PLAYGROUND_IDEAS: Readonly<Record<PlaygroundKind, readonly PlaygroundIdea[]>> = {
  App: [
    {
      label: "Webseite",
      goal: "Eine kompakte Webseite für mein Projekt mit Überschriften, kurzen Texten und einer Liste der wichtigsten Angebote. Nur statische Inhalte.",
    },
    {
      label: "Trink-Tracker",
      goal: "Ein Trink-Tracker: Ich trage jedes Glas Wasser ein und sehe mein Tagesziel von 8 Gläsern.",
    },
    {
      label: "Rechnung teilen",
      goal: "Ein Rechner, der eine Rechnung samt Trinkgeld in Prozent auf mehrere Personen teilt.",
    },
    {
      label: "Morgenroutine",
      goal: "Eine Morgenroutine zum Abhaken mit einem 5-Minuten-Timer zum Dehnen.",
    },
    {
      label: "Lerntagebuch",
      goal: "Ein Lerntagebuch: Fach, Minuten und Datum festhalten, dazu drei kurze Lerntipps.",
    },
  ],
  Spiel: [
    {
      label: "Hauptstadt-Quiz",
      goal: "Ein Quiz mit 8 Fragen zu Hauptstädten in Europa und einer kurzen Erklärung nach jeder Antwort.",
    },
    {
      label: "Weltraum-Memory",
      goal: "Ein Memory mit 8 Kartenpaaren aus dem Weltraum: Planeten, Raketen und Sterne.",
    },
    {
      label: "Schnelle Finger",
      goal: "Ein Reaktionsspiel: 30 Sekunden lang so viele Sterne wie möglich antippen.",
    },
    {
      label: "Labyrinth",
      goal: "Ein Labyrinth mit drei Leveln, in dem ich Kristalle sammle. Jedes Level wird schwerer.",
    },
  ],
};

export type PlaygroundTemplate = Readonly<{
  id: string;
  title: string;
  description: string;
  part: PlaygroundPart;
  kind: PlaygroundKind;
  /** Has to match the grammar in mira-local-app-template, otherwise it would need a provider. */
  prompt: string;
}>;
/** Built on the device, without any AI provider. */
export const PLAYGROUND_TEMPLATES: readonly PlaygroundTemplate[] = [
  {
    id: "checklist",
    title: "Checkliste",
    description: "Punkte zum Abhaken",
    part: "checklist",
    kind: "App",
    prompt: MIRA_LOCAL_APP_TEMPLATE_EXAMPLE,
  },
  {
    id: "log",
    title: "Protokoll",
    description: "Eigene Werte festhalten",
    part: "entry-log",
    kind: "App",
    prompt:
      "Erstelle eine Protokoll-App namens Lernzeit mit Feldern: Text Fach; Zahl Minuten; Datum Tag",
  },
  {
    id: "timer",
    title: "Fokus-Timer",
    description: "25 Minuten, Pause, Neustart",
    part: "timer",
    kind: "App",
    prompt: "Erstelle eine Timer-App namens Fokus mit 25 Minuten",
  },
  {
    id: "quiz",
    title: "Wissensduell",
    description: "Fünf Fragen, sofort spielbar",
    part: "quiz",
    kind: "Spiel",
    prompt: MIRA_LOCAL_GAME_STARTER_PROMPT,
  },
];

export function buildPlaygroundRequest(kind: PlaygroundKind, goal: string): string {
  const subject = kind === "Spiel" ? "ein individuelles Spiel" : "eine individuelle App";
  return `Entwickle mir ${subject}: ${goal.trim()}`;
}

/** Next steps that make sense for exactly this app; nothing is offered that it already has. */
export function suggestPlaygroundRefinements(manifest: MarketplaceAuthoredManifest): string[] {
  const parts = new Set(playgroundPartsOf(manifest));
  const suggestions: string[] = [];
  if (parts.has("quiz")) suggestions.push("Mach die Fragen schwerer", "Ergänze zwei Fragen");
  if (parts.has("memory-game")) suggestions.push("Ändere das Thema der Karten auf Tiere");
  if (parts.has("reflex-game")) suggestions.push("Mach das Spiel schneller und kürzer");
  if (parts.has("maze-game")) suggestions.push("Mach das letzte Level schwerer");
  if (parts.has("connect-game")) suggestions.push("Mach das Spielfeld größer");
  const isGame = suggestions.length > 0;
  if (!isGame && !parts.has("checklist")) suggestions.push("Ergänze eine Checkliste");
  if (!isGame && !parts.has("timer")) suggestions.push("Füge einen Timer hinzu");
  if (!parts.has("stats")) suggestions.push("Zeig oben die wichtigsten Zahlen");
  suggestions.push("Mach die Texte kürzer");
  return suggestions.slice(0, 4);
}
