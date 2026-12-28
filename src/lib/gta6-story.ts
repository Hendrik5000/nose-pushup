/**
 * Die Geschichte von GTA VI als Liste: Name, Kapitel, Figur und Startort jeder
 * Hauptmission. Es sind reine Fakten aus den im Hub genannten Quellen. Hinweise
 * und Warnungen sind eigene Texte von Alo. Innerhalb eines Kapitels lässt das
 * Spiel oft mehrere Missionen gleichzeitig zu, deshalb kann die Reihenfolge
 * beim Spielen abweichen.
 */

export type Gta6StoryWho = "Jason" | "Lucia" | "Beide";

export type Gta6StoryMission = {
  id: string;
  title: string;
  chapter: number;
  who: Gta6StoryWho;
  where: string;
};

export type Gta6Chapter = {
  number: number;
  title: string;
  place: string;
  /** Kürzel des Ortes aus gta6-places.ts, für Karte und Titelbild. */
  region: "leonida-keys" | "port-gellhorn" | "vice-city";
};

export const GTA6_CHAPTERS: readonly Gta6Chapter[] = Object.freeze([
  { number: 1, title: "Just Like Paradise", place: "Leonida Keys", region: "leonida-keys" },
  { number: 2, title: "Paradise Lost", place: "Port Gellhorn", region: "port-gellhorn" },
  { number: 3, title: "T**s Ass Drug Money", place: "Vice City", region: "vice-city" },
  { number: 4, title: "Vice City, Baby", place: "Vice City", region: "vice-city" },
  { number: 5, title: "Top of the World, Ma", place: "Vice City und Leonida", region: "vice-city" },
]);

const J = "Jason";
const L = "Lucia";
const B = "Beide";

type Row = readonly [title: string, who: Gta6StoryWho, where: string];

const rows: Record<number, readonly Row[]> = {
  1: [
    ["Prologue", L, "Haftanstalt Hamlet"],
    ["Gone Fishing", J, "Cals Boot"],
    ["Gear Up", J, "Chuck’s Tackle & Shot, Key Lento"],
    ["Just a Scratch", J, "Coastal Auto Care"],
    ["Lab Fees", J, "Moonstone Boutique, Key Lento"],
    ["Unwanted Attention", J, "Cals Angelplatz an der Highway-Brücke"],
    ["Pipework", J, "Key Lento"],
    ["Hey Arnold!", J, "Key Lento"],
    ["Island Dreams", J, "Key Lento"],
    ["Feng Shui", J, "Jasons Haus, Key Lento"],
    ["Coming Home", J, "Hamlet"],
    ["Buck Me", J, "Key Lento"],
    ["Clean Up After Donnie", J, "Angelplatz westlich von Hamlet"],
    ["Down to Earth", J, "Key Lento"],
    ["Clear Skies", J, "Sherwin Boatworks, Southwind"],
    ["Day Release", B, "Key Lento"],
    ["Swamped", J, "Key Lento"],
    ["Don Gone", J, "Key Lento"],
    ["Recalibration", J, "Jasons Haus, Key Lento"],
    ["Tourist Trap", B, "Key Lento"],
    ["Home Sweet Home", L, "Jasons Haus, Key Lento"],
    ["Discharge Time", B, "Krankenhaus von Vice City"],
  ],
  2: [
    ["What’s in the Bag?", L, "Starlet Motel"],
    ["Ambulance Chaser", L, "Starlet Motel"],
    ["Just Moved In", L, "Starlet Motel"],
    ["Girls’ Trip", L, "Starlet Motel"],
    ["Moses", L, "Port Gellhorn"],
    ["Daily Driver", L, "Port Gellhorn"],
    ["Slam Dunk", L, "Dunks Wohnwagen, Port Gellhorn"],
    ["Breakfast Run", L, "Zimmer im Starlet Motel"],
    ["Coffee Break", J, "Starlet Motel"],
    ["Afternoon Delight", B, "Port Gellhorn"],
    ["Checking Out", B, "Starlet Motel"],
  ],
  3: [
    ["Welcome to Vice City", J, "Highway nach Vice City"],
    ["Dealer’s Choice", J, "Crosstown"],
    ["Meet the Heders", B, "Bayside"],
    ["Dubious Provenance", B, "Bayside"],
    ["Mami Knows Best", L, "Peacock Bay"],
    ["South Leonida Real Estate", L, "Hamlet"],
    ["Tyrone", J, "Tyrones Wohnblock"],
    ["Here, Kitty Kitty", J, "Tyrones Wohnung"],
    ["Car Service", L, "Werkstatt in Salton"],
    ["Top Billing", B, "Crosstown"],
    ["Boobie Time", J, "Crosstown"],
    ["First Impressions", B, "Waxman Island, Vice Beach"],
    ["Caught Slipping", B, "Bayside"],
    ["Crosstown Traffic", B, "Docks in La Perle"],
    ["Credit Check", B, "Crosstown"],
    ["Steal the Zorrusso for Randy", B, "Hathaway Apartments, Ocean Beach"],
    ["Sinfrontera National Bank", L, "Tequesta"],
    ["Security Expert", L, "Estates at Lake Bonner"],
    ["Ride or Die", J, "Crosstown"],
    ["Company Property", B, "Hamlet"],
    ["The Missing Link", B, "Watson Bay"],
    ["Safe Word", B, "Stockyard"],
    ["Cooties", B, "Crosstown"],
    ["Hidden Charges", B, "Rauls Planungsraum"],
    ["Bricked Up", B, "Bayside"],
    ["The Cartel Heist", B, "Stockyard"],
  ],
  4: [
    ["Ocean Beach", J, "Bayside"],
    ["Another Life", L, "Lucias altes Haus"],
    ["Company Cars", J, "Y Hotel, Washington Beach"],
    ["Lawyer Up", J, "Lucretia Law Group, Downtown"],
    ["Party Hard", B, "Privatjet-Lounge am Flughafen"],
    ["Heavy Lifting", B, "Crosstown"],
    ["Photo/Shoot", B, "Borough Condos, Tequesta"],
    ["Making Gainz", L, "Stockyard"],
    ["Blood Sweat and Gear", L, "Ajax Gym"],
    ["Watch It", J, "Washington Beach"],
    ["Amateur Hour", L, "Washington Beach"],
    ["Cash Injections", L, "Ocean Beach"],
    ["Dirty Work", B, "Rauls Planungsraum, Stockyard"],
    ["Too Much Baggage", J, "Flughafen VCIA"],
    ["Adventures in Babysitting", J, "Villa von Andrés de León"],
    ["Fresh Evidence", J, "Crosstown"],
    ["Child’s Play", B, "Megamundo"],
    ["Power Play", B, "Salton"],
    ["Close Surveillance", J, "Ocean Beach"],
    ["Delivery Method", J, "Crosstown"],
    ["Team Building", L, "Washington Beach"],
    ["Fully Catered", B, "Flughafen VCIA"],
    ["Headliners", B, "Washington Beach"],
    ["VCIA Takedown", B, "Stockyard"],
    ["Sunset", B, "Washington Beach"],
    ["Starting from Zero", B, "Direkt nach „Sunset“"],
  ],
  5: [
    ["Bird in the Hand", B, "Giorgios Turm"],
    ["Taking Liberties", J, "Giorgios Turm"],
    ["VC Baby", J, "Giorgios Penthouse"],
    ["Doggie Bag", L, "Inseln östlich des Flughafens"],
    ["Operation Savage Glory", B, "Tequesta Retreat"],
    ["Protective Custody", B, "Downtown"],
    ["The End of the Road", B, "Leonida Keys"],
  ],
};

function storyId(title: string) {
  return title
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Alle 92 Hauptmissionen. Einige Listen zählen 91, weil sie zwei zusammenfassen. */
export const GTA6_STORY: readonly Gta6StoryMission[] = Object.freeze(
  GTA6_CHAPTERS.flatMap(({ number }) =>
    rows[number].map(([title, who, where]) => ({
      id: storyId(title),
      title,
      chapter: number,
      who,
      where,
    })),
  ),
);

/** Nach diesen Missionen geht es im Kapitel nicht mehr zurück. */
export const GTA6_NO_RETURN: Readonly<Record<string, string>> = Object.freeze({
  "tourist-trap":
    "Danach laufen die letzten Missionen von Kapitel 1 direkt durch. Nur das Geld auf dem Familienkonto kommt mit in Kapitel 2.",
  "checking-out":
    "Damit verlässt du das Motel und Port Gellhorn. Erledige vorher Aufträge mit Sanduhr-Symbol und Brets erste Jagd.",
  "the-cartel-heist": "Das ist das Finale von Kapitel 3. Bring vorher offene Aufträge zu Ende.",
  sunset: "Damit beginnt Kapitel 5. Bring vorher offene Aufträge zu Ende.",
  "protective-custody":
    "Kurz davor fragt dich das Spiel an Abes Bürotür, ob du fortfahren willst. Zahle vorher auf das Familienkonto ein.",
});

export type Gta6Missable = { id: string; title: string; chapter: number; hint: string };

/** Zusatzaufträge, die später verschwinden. Für Trophäen und 100 % zählt keiner davon. */
export const GTA6_MISSABLES: readonly Gta6Missable[] = Object.freeze([
  {
    id: "shirleys-rum",
    title: "Get Shirley’s Rum",
    chapter: 1,
    hint: "Gibt es nur in Kapitel 1.",
  },
  {
    id: "steal-the-scooter",
    title: "Steal the Scooter",
    chapter: 1,
    hint: "Gibt es nur in Kapitel 1.",
  },
  {
    id: "race-against-yago",
    title: "Race Against Yago",
    chapter: 3,
    hint: "Fahr das Rennen, sobald es auftaucht. Es verschwindet nach einer Weile.",
  },
  {
    id: "pool-day",
    title: "Pool Day",
    chapter: 4,
    hint: "Taucht früh im Kapitel auf und bleibt nicht lange.",
  },
  {
    id: "free-call",
    title: "This Is a Free Call From…",
    chapter: 4,
    hint: "Nur mit Lucia und nur für kurze Zeit.",
  },
]);

export const GTA6_STORY_TOTAL = GTA6_STORY.length;

export function gta6ChapterMissions(chapter: number) {
  return GTA6_STORY.filter((mission) => mission.chapter === chapter);
}
