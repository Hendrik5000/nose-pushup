/** Alo's own small tools. Each opens above the page one is on, from anywhere in the app. */
export const ALO_TOOLS = {
  max: {
    name: "Maximalkraft",
    hint: "Schätzung aus Gewicht und Wiederholungen",
    words: "1rm maximum bankdrücken gewicht rechner kraft",
    area: "training",
  },
  plates: {
    name: "Hantelscheiben",
    hint: "Welche Scheiben auf die Stange kommen",
    words: "langhantel gewicht stange rechner",
    area: "training",
  },
  warmup: {
    name: "Aufwärmen",
    hint: "Geführt und passend zur Übung",
    words: "aufwärmprogramm dehnen mobilität",
    area: "training",
  },
  metronome: {
    name: "Metronom",
    hint: "Takt für Übungen oder Musik",
    words: "tempo bpm takt rhythmus musik",
    area: "training",
  },
  race: {
    name: "Lauf und Kraft",
    hint: "8 Runden stoppen · Mira wertet eingegebene Zeiten aus",
    words:
      "wettkampf hybrid zirkel stationen ausdauer zwischenzeit stoppuhr abschnittszeiten laufzeiten auswerten",
    area: "training",
  },
  boss: {
    name: "Boss-Kampf",
    hint: "Jede Wiederholung ist ein Treffer",
    words: "gegner monster besiegen schaden motivation spiel",
    area: "training",
  },
  wheel: {
    name: "Glücksrad",
    hint: "Dreh dir dein nächstes Training",
    words: "zufall roulette workout überraschung training vorschlag",
    area: "training",
  },
  muscles: {
    name: "Muskelkarte",
    hint: "Welche Muskeln zuletzt dran waren",
    words: "körper 3d modell muskelgruppen brust rücken beine",
    area: "training",
  },
  food: {
    name: "Essen",
    hint: "Aufschreiben, was es gab",
    words: "ernährung kalorien eiweiß protein mahlzeit tagebuch frühstück mittag abendessen",
    area: "health",
  },
  body: {
    name: "Körpermaße",
    hint: "Umfänge mit Verlauf",
    words: "bauch brust arm taille umfang messen",
    area: "health",
  },
  sleepfit: {
    name: "Schlaf und Training",
    hint: "Was sich gemeinsam verändert",
    words: "zusammenhang vergleich erholung",
    area: "health",
  },
  grades: {
    name: "Noten",
    hint: "Durchschnitt und was du noch brauchst",
    words: "schule zeugnis durchschnitt punkte klausur",
    area: "school",
  },
  cards: {
    name: "Lernkarten aus Text",
    hint: "Aus Notizen oder einem Foto",
    words: "vokabeln karteikarten lernen schule",
    area: "school",
  },
  freetime: {
    name: "Freie Zeit",
    hint: "Lücken in Stundenplan und Kalender",
    words: "wann frei lücke termin planen",
    area: "school",
  },
  shopping: {
    name: "Einkaufsliste",
    hint: "Nach Abteilungen sortiert",
    words: "einkaufen supermarkt lebensmittel",
    area: "daily",
  },
  countdown: {
    name: "Countdowns",
    hint: "Tage bis zu dem, was kommt",
    words: "ferien geburtstag tage bis",
    area: "daily",
  },
  spaces: {
    name: "Spaces",
    hint: "Dein Dashboard für Schule, Gym, Gaming und Nacht",
    words: "homescreen startseite modus schule gym gaming nacht uhrzeit automatisch widgets",
    area: "daily",
  },
  diary: {
    name: "Tagebuch",
    hint: "Stimmung, Gedanken und ein Foto",
    words: "journal tag erinnerung gefühl",
    area: "daily",
  },
  arcade: {
    name: "Spiel des Tages",
    hint: "Jeden Tag ein neues Minispiel",
    words: "arcade minispiel reaktion merken rechnen quiz rangliste freunde täglich",
    area: "play",
  },
  duel: {
    name: "Tagesduell",
    hint: "Vier Runden gegen einen Freund",
    words: "daily duel wissen reaktion logik geschick quiz herausforderung freunde",
    area: "play",
  },
  universe: {
    name: "Alo Universum",
    hint: "Deine Apps und Freunde als Planeten",
    words: "planeten weltall 3d navigation apps freunde galaxie",
    area: "play",
  },
  world: {
    name: "Deine Welt",
    hint: "Eine Insel, die mit dir wächst",
    words: "alo worlds insel landschaft fortschritt bäume häuser",
    area: "play",
  },
  life: {
    name: "Dein Charakter",
    hint: "Sechs Fähigkeiten, die mit dir wachsen",
    words: "rpg level fähigkeiten stärke intelligenz strategie rahmen abzeichen fortschritt",
    area: "play",
  },
  capsule: {
    name: "Zeitkapsel",
    hint: "Eine Nachricht an dein späteres Ich",
    words: "brief zukunft jahr nachricht erinnerung öffnen",
    area: "play",
  },
} as const satisfies Record<
  string,
  {
    name: string;
    hint: string;
    words: string;
    area: "training" | "health" | "school" | "daily" | "play";
  }
>;
export type AloToolId = keyof typeof ALO_TOOLS;
export type AloToolArea = (typeof ALO_TOOLS)[AloToolId]["area"];
export const isAloTool = (id: unknown): id is AloToolId =>
  typeof id === "string" && Object.hasOwn(ALO_TOOLS, id);
export const toolsOf = (area: AloToolArea) =>
  (Object.keys(ALO_TOOLS) as AloToolId[]).filter((id) => ALO_TOOLS[id].area === area);

export const OPEN_ALO_TOOL = "alo-open-tool";
export type OpenAloTool = { tool: AloToolId; start?: string };
/** `start` is a first value the tool understands, such as a speed or a date. */
export function openAloTool(tool: AloToolId, start?: string) {
  window.dispatchEvent(new CustomEvent<OpenAloTool>(OPEN_ALO_TOOL, { detail: { tool, start } }));
}
