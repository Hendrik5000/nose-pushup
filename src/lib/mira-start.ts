/** Questions for each page and everything that "/" offers in Mira's field. */
import type { AloToolId } from "./alo-tools";

export type MiraIdeaIcon =
  | "sleep"
  | "water"
  | "task"
  | "calendar"
  | "school"
  | "alarm"
  | "training"
  | "explain"
  | "write"
  | "ideas";
/** Splits a skill into its text and the place where writing goes on. */
export function openMiraText(text: string): { value: string; caret: number } {
  const caret = text.indexOf("|");
  return caret < 0
    ? { value: text, caret: text.length }
    : { value: text.slice(0, caret) + text.slice(caret + 1), caret };
}

/** Questions that fit the page someone is on. They only fill the field. */
const PAGE_QUESTIONS: [RegExp, string, string[]][] = [
  [
    /^\/(health|alarm)/,
    "Gesundheit",
    ["500 ml getrunken", "Wie schlafe ich besser ein?", "Weck mich um 6:30"],
  ],
  [
    /^\/(training|exercises|workout|programs|calisthenics|cali-workout|run|coach|season|dashboard)/,
    "Training",
    [
      "3 × 10 Liegestütze, 60 Sekunden Pause",
      "Wie wärme ich mich richtig auf?",
      "Was hilft gegen Muskelkater?",
    ],
  ],
  [
    /^\/(games|gta6|battle|battle-league|leaderboard)/,
    "Spiele",
    ["Welches Spiel passt zu zehn freien Minuten?", "Wie werde ich im Schach besser?"],
  ],
  [
    /^\/(sports|football|match)/,
    "Sport",
    ["Erkläre mir die Abseitsregel", "Was bedeutet Tordifferenz?"],
  ],
  [
    /^\/(clubs|postfach)/,
    "Freunde",
    ["Formuliere eine Einladung zum gemeinsamen Training", "Aufgabe: Allen antworten"],
  ],
  [
    /^\/(profile|settings)/,
    "Einstellungen",
    ["Wie ändere ich die Farben von Alo?", "Wo sehe ich, was Mira über mich weiß?"],
  ],
];
export function miraPageQuestions(pathname: string): { page: string; questions: string[] } {
  const found = PAGE_QUESTIONS.find(([path]) => path.test(pathname));
  return found
    ? { page: found[1], questions: found[2] }
    : {
        page: "Alo",
        questions: ["Aufgabe: Tasche packen", "Was kann ich mit Alo alles machen?"],
      };
}

/** Everything the "/" in the field can open. `|` in a text marks where writing goes on. */
export type MiraSkill = {
  id: string;
  name: string;
  hint: string;
  words: string;
  icon:
    | MiraIdeaIcon
    | "note"
    | "routine"
    | "day"
    | "translate"
    | "summary"
    | "image"
    | "app"
    | "voice"
    | "shopping"
    | "cards"
    | "grade"
    | "free"
    | "code";
  text?: string;
  open?: "image" | "app" | "voice" | "gallery";
  tool?: AloToolId;
};
export const MIRA_SKILLS: readonly MiraSkill[] = [
  {
    id: "aufgabe",
    name: "Aufgabe",
    hint: "Aufgabe: Milch kaufen",
    words: "todo erledigen",
    icon: "task",
    text: "Aufgabe: |",
  },
  {
    id: "notiz",
    name: "Notiz",
    hint: "Notiz: Idee festhalten",
    words: "merken",
    icon: "note",
    text: "Notiz: |",
  },
  {
    id: "erinnerung",
    name: "Erinnerung",
    hint: "Morgen um 18 Uhr",
    words: "erinnern",
    icon: "calendar",
    text: "Erinnere mich morgen um 18 Uhr an |",
  },
  {
    id: "termin",
    name: "Termin",
    hint: "Mit Datum und Uhrzeit",
    words: "kalender",
    icon: "calendar",
    text: "Termin: |",
  },
  {
    id: "routine",
    name: "Routine",
    hint: "Jede Woche dasselbe",
    words: "wiederholen woche",
    icon: "routine",
    text: "Jeden Montag |",
  },
  {
    id: "wecker",
    name: "Wecker",
    hint: "Weck mich um 6:30",
    words: "aufstehen",
    icon: "alarm",
    text: "Weck mich um |",
  },
  {
    id: "wasser",
    name: "Wasser",
    hint: "250 ml getrunken",
    words: "trinken health",
    icon: "water",
    text: "250 ml getrunken|",
  },
  {
    id: "schlaf",
    name: "Schlaf",
    hint: "7,5 Stunden geschlafen",
    words: "health nacht",
    icon: "sleep",
    text: "| Stunden geschlafen",
  },
  {
    id: "training",
    name: "Training",
    hint: "3 × 10 Liegestütze",
    words: "sport workout",
    icon: "training",
    text: "3 × 10 Liegestütze, 60 Sekunden Pause|",
  },
  {
    id: "einkauf",
    name: "Einkaufen",
    hint: "Milch, Eier und Brot",
    words: "einkaufsliste supermarkt",
    icon: "shopping",
    text: "Einkaufsliste: |",
  },
  {
    id: "lernkarten",
    name: "Lernkarten",
    hint: "Aus Notizen oder einem Foto",
    words: "vokabeln schule lernen",
    icon: "cards",
    tool: "cards",
  },
  {
    id: "note",
    name: "Note eintragen",
    hint: "2+ in Mathe geschrieben",
    words: "schule zeugnis",
    icon: "grade",
    text: "Note | in ",
  },
  {
    id: "frei",
    name: "Freie Zeit",
    hint: "Lücken in Stundenplan und Kalender",
    words: "wann zeit lücke",
    icon: "free",
    tool: "freetime",
  },
  {
    id: "bild",
    name: "Bild erstellen",
    hint: "Mit deinem eigenen Zugang",
    words: "foto malen",
    icon: "image",
    open: "image",
  },
  {
    id: "bilder",
    name: "Deine Bilder",
    hint: "Alles, was Mira gemalt hat",
    words: "galerie fotos",
    icon: "image",
    open: "gallery",
  },
  {
    id: "app",
    name: "App oder Spiel bauen",
    hint: "Im Playground",
    words: "playground programmieren",
    icon: "app",
    open: "app",
  },
  {
    id: "code",
    name: "Code",
    hint: "Am eigenen GitHub-Repository",
    words: "programmieren repository github agent alo code",
    icon: "code",
    text: "/code |",
  },
  {
    id: "sprechen",
    name: "Freisprechen",
    hint: "Mit Mira reden",
    words: "stimme sprache",
    icon: "voice",
    open: "voice",
  },
  {
    id: "erklaeren",
    name: "Erklären",
    hint: "Einfach und mit Beispiel",
    words: "lernen schule",
    icon: "explain",
    text: "Erkläre mir einfach und mit einem Beispiel: |",
  },
  {
    id: "uebersetzen",
    name: "Übersetzen",
    hint: "In eine andere Sprache",
    words: "englisch sprache",
    icon: "translate",
    text: "Übersetze ins Englische: |",
  },
  {
    id: "kurz",
    name: "Zusammenfassen",
    hint: "Das Wichtigste in Punkten",
    words: "text kürzen",
    icon: "summary",
    text: "Fasse in kurzen Punkten zusammen: |",
  },
];
const plain = (text: string) =>
  text
    .toLocaleLowerCase("de")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
/** Null while the field is not a "/" command. Names come before other fitting words. */
export function findMiraSkills(input: string): MiraSkill[] | null {
  const match = /^\/([\p{L}]*)$/u.exec(input);
  if (!match) return null;
  const typed = plain(match[1]);
  const rank = ({ name, words }: MiraSkill) =>
    plain(name).startsWith(typed) ? 0 : plain(`${name} ${words}`).includes(typed) ? 1 : 2;
  return MIRA_SKILLS.filter((skill) => rank(skill) < 2).sort((a, b) => rank(a) - rank(b));
}
