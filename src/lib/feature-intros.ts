import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { ALO_TOOLS, type AloToolId } from "@/lib/alo-tools";

/** What a small film shows. The drawings themselves live in `components/film/scenes.tsx`. */
export type SceneId =
  | "talk"
  | "coach"
  | "chat"
  | "count"
  | "health"
  | "week"
  | "inbox"
  | "shopping"
  | "warmup"
  | "grades"
  | "apps"
  | "games"
  | "tools"
  | "exercises"
  | "store"
  | "ranking"
  | "season"
  | "max"
  | "body"
  | "duel"
  | "score"
  | "route"
  | "sleep"
  | "friends"
  | "devices"
  | "skills"
  | "alarm"
  | "countdown"
  | "page"
  | "beat"
  | "plates"
  | "cards"
  | "looks"
  | "day"
  | "gap"
  | "coast"
  | "diary"
  | "food"
  | "race"
  | "life"
  | "boss"
  | "wheel"
  | "muscles"
  | "capsule"
  | "arcade"
  | "world"
  | "universe"
  | "spaces";

export type FeatureIntro = Readonly<{
  id: string;
  title: string;
  /** Two or three short sentences, the most useful first. */
  points: readonly string[];
  scene: SceneId;
  /** Colour of the stage, an oklch hue. */
  hue: number;
  /** A guided tour that shows the same on the real page. */
  tour?: string;
}>;

const PAGE_INTROS: Readonly<Record<string, FeatureIntro>> = {
  "/ai": {
    id: "mira",
    title: "Das ist Mira",
    points: [
      "Schreib oder sprich einfach, was du brauchst.",
      "Sie trägt Werte ein, plant Termine und startet dein Training.",
      "Alles lässt sich mit einem Tipp zurücknehmen.",
    ],
    scene: "talk",
    hue: 285,
    tour: "mira",
  },
  "/mira-agent": {
    id: "mira-agent",
    title: "Mira erledigt es für dich",
    points: [
      "Schreib ihr ein Ziel, und sie macht einen Plan.",
      "Du siehst jeden Schritt und kannst sie jederzeit anhalten.",
      "Gespeichert wird erst, was du bestätigst.",
    ],
    scene: "talk",
    hue: 210,
  },
  "/alo-code": {
    id: "alo-code",
    title: "Alo Code: dein Programmier-Agent",
    points: [
      "Schreib ihm wie Mira, er arbeitet in deinem GitHub-Repository.",
      "Du siehst jede Änderung, bevor sie auf GitHub landet.",
      "Schlagen Tests fehl, kann er den Fehler beheben.",
    ],
    scene: "apps",
    hue: 160,
  },
  "/chat": {
    id: "nexus",
    title: "Nexus: deine Chats",
    points: [
      "Schreib mit Freunden, allein oder in Räumen.",
      "Bilder und Videos spielen direkt im Chat.",
      "Halte eine Nachricht gedrückt, um zu reagieren.",
    ],
    scene: "chat",
    hue: 340,
    tour: "nexus",
  },
  "/training": {
    id: "training",
    title: "Trainieren mit Alo",
    points: [
      "Alo zählt mit: per Nase, von Hand oder mit der Kamera.",
      "Sätze und Pausen stellst du vorher ein.",
    ],
    scene: "count",
    hue: 25,
    tour: "sports",
  },
  "/exercises": {
    id: "exercises",
    title: "Alle Übungen",
    points: ["Such eine Übung oder wähle deinen Fokus.", "Deine Lieblinge kannst du dir merken."],
    scene: "exercises",
    hue: 45,
  },
  "/programs": {
    id: "programs",
    title: "Dein Programm",
    points: ["Wähle einen Plan, Alo verteilt ihn auf die Woche.", "Erledigte Tage haken sich ab."],
    scene: "week",
    hue: 150,
  },
  "/coach": {
    id: "coach",
    title: "Dein Coach",
    points: [
      "Stell Fragen zu Training und Erholung.",
      "Frag auch nach einem Plan, Schritt für Schritt.",
    ],
    scene: "coach",
    hue: 200,
  },
  "/calisthenics": {
    id: "calisthenics",
    title: "Calisthenics",
    points: [
      "Schritt für Schritt bis zur Planche.",
      "Jeder Tag hat einen Fokus, auch der Ruhetag.",
    ],
    scene: "skills",
    hue: 60,
  },
  "/health": {
    id: "health",
    title: "Deine Gesundheit",
    points: [
      "Wasser, Schlaf und Stimmung mit einem Tipp eintragen.",
      "Die Ringe zeigen, wie weit du heute bist.",
    ],
    scene: "health",
    hue: 220,
    tour: "health",
  },
  "/run": {
    id: "run",
    title: "Laufen",
    points: ["Starte den Lauf, Alo zeichnet deine Strecke.", "Tempo und Länge siehst du danach."],
    scene: "route",
    hue: 165,
  },
  "/battle": {
    id: "battle",
    title: "Duelle",
    points: ["Fordere Freunde heraus.", "Wer mehr schafft, gewinnt die Runde."],
    scene: "duel",
    hue: 15,
  },
  "/leaderboard": {
    id: "leaderboard",
    title: "Rangliste",
    points: ["Sieh, wo du unter allen stehst.", "Jedes Training zählt mit."],
    scene: "ranking",
    hue: 85,
  },
  "/season": {
    id: "season",
    title: "Die Saison",
    points: ["Sammle Punkte und steig auf bis Elite.", "Für Münzen gibt es Belohnungen."],
    scene: "season",
    hue: 95,
  },
  "/clubs": {
    id: "clubs",
    title: "Clubs",
    points: ["Tritt einem Club bei oder gründe einen.", "Zusammen schafft ihr das Wochenziel."],
    scene: "friends",
    hue: 310,
  },
  "/games": {
    id: "games",
    title: "Spiele",
    points: ["Rätsel, Schach und schnelle Runden.", "Beim Spielen hast du den ganzen Bildschirm."],
    scene: "games",
    hue: 30,
    tour: "games",
  },
  "/gta6": {
    id: "gta6",
    title: "GTA VI Hub",
    points: [
      "Neuigkeiten, Karte und Garage rund um GTA VI.",
      "Mira beantwortet deine Fragen dazu.",
    ],
    scene: "coast",
    hue: 350,
  },
  "/marketplace": {
    id: "marketplace",
    title: "Marketplace",
    points: ["Entdecke Apps und füge sie Alo hinzu.", "Oder baue mit Mira deine eigene."],
    scene: "store",
    hue: 255,
    tour: "marketplace",
  },
  "/tools": {
    id: "tools",
    title: "Werkzeuge",
    points: ["Kleine Helfer für Training, Schule und Alltag.", "Die Suche findet jedes davon."],
    scene: "tools",
    hue: 180,
  },
  "/browser": {
    id: "browser",
    title: "Browser",
    points: ["Suche und lies, ohne Alo zu verlassen.", "Mira fasst dir eine Seite zusammen."],
    scene: "page",
    hue: 240,
    tour: "browser",
  },
  "/alarm": {
    id: "alarm",
    title: "Wecker",
    points: [
      "Stell eine Uhrzeit ein, Alo weckt dich jeden Tag.",
      "Wichtig: Alo muss dafür geöffnet bleiben.",
    ],
    scene: "alarm",
    hue: 70,
  },
  "/postfach": {
    id: "postfach",
    title: "Postfach",
    points: ["Einladungen und Hinweise an einem Ort.", "Einladungen nimmst du gleich hier an."],
    scene: "inbox",
    hue: 210,
  },
  "/news": {
    id: "news",
    title: "Alo News",
    points: [
      "Lies offizielle Alo-Mitteilungen und belegte Code-Updates.",
      "Öffne die Saison-Übersicht direkt von hier.",
    ],
    scene: "page",
    hue: 210,
  },
  "/dashboard": {
    id: "dashboard",
    title: "Dein Dashboard",
    points: ["Dein Tag vom Morgen bis zum Abend.", "Du bestimmst, welche Karten hier liegen."],
    scene: "day",
    hue: 235,
  },
  "/areas": {
    id: "library",
    title: "Alle Apps",
    points: ["Hier findest du alles, was Alo kann.", "Hefte Lieblinge unten an die Leiste."],
    scene: "apps",
    hue: 265,
    tour: "library",
  },
  "/mira-devices": {
    id: "devices",
    title: "Deine Geräte",
    points: [
      "Verbinde deinen Computer mit Mira.",
      "Du gibst Aktionen frei und kannst alles stoppen.",
    ],
    scene: "devices",
    hue: 195,
  },
  "/profile": {
    id: "settings",
    title: "Mach Alo zu deinem",
    points: ["Farbe, Stil und Bewegung wählst du selbst.", "Oben findest du jede Einstellung."],
    scene: "looks",
    hue: 300,
    tour: "settings",
  },
  "/sports": {
    id: "sports",
    title: "Alo Sports",
    points: ["Spiele, Ergebnisse und Tabellen.", "Merk dir Teams, sie stehen dann oben."],
    scene: "score",
    hue: 145,
  },
  "/football": {
    id: "football",
    title: "Fußball",
    points: ["Der Spieltag deiner Liga auf einen Blick.", "Dazu Tabelle und Nationalteams."],
    scene: "score",
    hue: 135,
    tour: "football",
  },
};

const TOOL_SCENES: Readonly<Record<AloToolId, { scene: SceneId; hue: number; point: string }>> = {
  max: {
    scene: "max",
    hue: 25,
    point: "Gib Gewicht und Wiederholungen ein, den Rest rechnet Alo.",
  },
  plates: { scene: "plates", hue: 250, point: "Alo zeigt dir, was links und rechts drauf muss." },
  warmup: { scene: "warmup", hue: 45, point: "Alo führt dich durch jede Bewegung." },
  metronome: { scene: "beat", hue: 320, point: "Stell das Tempo ein und bleib im Takt." },
  race: { scene: "race", hue: 30, point: "Lauf, Station, Lauf: Ein Tipp stoppt jeden Abschnitt." },
  boss: { scene: "boss", hue: 10, point: "Deine gespeicherten Trainings treffen den Boss." },
  wheel: { scene: "wheel", hue: 60, point: "Einmal drehen, dann loslegen." },
  muscles: { scene: "muscles", hue: 0, point: "Dreh den Körper und tippe einen Muskel an." },
  food: { scene: "food", hue: 140, point: "Schreib „2 Brötchen mit Käse“, den Rest rechnet Alo." },
  body: { scene: "body", hue: 170, point: "Trag Umfänge ein und sieh, was sich ändert." },
  sleepfit: { scene: "sleep", hue: 265, point: "Schlaf und Training liegen übereinander." },
  grades: { scene: "grades", hue: 200, point: "Trag Noten ein, Alo rechnet den Schnitt." },
  cards: { scene: "cards", hue: 290, point: "Aus deinem Text werden Karten zum Umdrehen." },
  freetime: { scene: "gap", hue: 150, point: "Alo findet die Lücken in deinem Tag." },
  shopping: { scene: "shopping", hue: 350, point: "Schreib alles auf einmal, wische zum Abhaken." },
  countdown: { scene: "countdown", hue: 80, point: "Sieh, wie viele Tage es noch sind." },
  diary: { scene: "diary", hue: 330, point: "Halte fest, wie dein Tag war." },
  arcade: { scene: "arcade", hue: 330, point: "Jeden Tag ein anderes Spiel, für alle dasselbe." },
  duel: { scene: "duel", hue: 25, point: "Vier Runden, dann schickst du dein Ergebnis ab." },
  universe: { scene: "universe", hue: 260, point: "Dreh das All und lande bei einer App." },
  spaces: { scene: "spaces", hue: 220, point: "Für jeden Teil des Tages ein eigenes Dashboard." },
  world: { scene: "world", hue: 150, point: "Deine Insel wächst mit allem, was du tust." },
  life: { scene: "life", hue: 285, point: "Training, Lernen und Spiele machen dich stärker." },
  capsule: { scene: "capsule", hue: 300, point: "Schreib dir etwas, das erst später aufgeht." },
};

/** The intro of a page, or nothing for pages in the middle of something, such as a workout. */
export function introForPage(pathname: string): FeatureIntro | null {
  return PAGE_INTROS[pathname.replace(/\/+$/, "") || "/"] ?? null;
}

export function introForTool(tool: AloToolId): FeatureIntro {
  const { scene, hue, point } = TOOL_SCENES[tool];
  return { id: `tool-${tool}`, title: ALO_TOOLS[tool].name, points: [point], scene, hue };
}

export const INTRO_PAGES = Object.freeze(Object.keys(PAGE_INTROS));

type IntroState = { seen: readonly string[]; off: boolean };
type Store = Pick<Storage, "getItem" | "setItem">;

export const introKey = (userId: string) => scopedStorageKey("alo-intros-v1", userId);

export function readIntros(storage: Store, userId: string): IntroState {
  try {
    const value = JSON.parse(storage.getItem(introKey(userId)) ?? "null") as Partial<IntroState>;
    return {
      seen: Array.isArray(value?.seen) ? value.seen.filter((id) => typeof id === "string") : [],
      off: value?.off === true,
    };
  } catch {
    return { seen: [], off: false };
  }
}

function write(storage: Store, userId: string, state: IntroState) {
  try {
    storage.setItem(introKey(userId), JSON.stringify(state));
  } catch {
    /* Without storage the intro is shown again, nothing else is lost. */
  }
}

export function wantsIntro(storage: Store, userId: string, id: string) {
  const { seen, off } = readIntros(storage, userId);
  return !off && !seen.includes(id);
}

export function markIntro(storage: Store, userId: string, id: string) {
  const state = readIntros(storage, userId);
  if (!state.seen.includes(id)) write(storage, userId, { ...state, seen: [...state.seen, id] });
}

/** Turned back on, every feature introduces itself once more. */
export function setIntros(storage: Store, userId: string, on: boolean) {
  write(
    storage,
    userId,
    on ? { seen: [], off: false } : { ...readIntros(storage, userId), off: true },
  );
}
