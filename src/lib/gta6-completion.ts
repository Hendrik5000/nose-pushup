/**
 * Die 100-%-Liste des Spiels mit den Zahlen aus den im Hub genannten Quellen.
 * `target` ist der Wert, den das Spiel verlangt, `total` alles, was es gibt.
 */

export type Gta6GoalGroup = "Überfälle" | "Sammeln" | "Aktivitäten" | "Entdecken";

export type Gta6Goal = {
  id: string;
  label: string;
  group: Gta6GoalGroup;
  target: number;
  total?: number;
  money?: true;
  hint: string;
};

export const GTA6_GOAL_GROUPS: readonly Gta6GoalGroup[] = Object.freeze([
  "Überfälle",
  "Sammeln",
  "Aktivitäten",
  "Entdecken",
]);

const goal = (
  group: Gta6GoalGroup,
  id: string,
  label: string,
  target: number,
  hint: string,
  extra: { total?: number; money?: true } = {},
): Gta6Goal => ({ id, label, group, target, hint, ...extra });

/** 34 Zähler. Die Story ist der 35. Punkt und ergibt sich aus der Missionsliste. */
export const GTA6_GOALS: readonly Gta6Goal[] = Object.freeze([
  goal(
    "Überfälle",
    "gang-operations",
    "Gang-Verstecke geräumt",
    39,
    "Alle wichtigen Wertsachen mitnehmen.",
  ),
  goal(
    "Überfälle",
    "bank-jobs",
    "Banken ausgeraubt",
    22,
    "Ab der Mission „Credit Check“ in Kapitel 3.",
  ),
  goal(
    "Überfälle",
    "vaults",
    "Tresorräume geknackt",
    8,
    "Nur in den acht großen Banken, ab Kapitel 4.",
  ),
  goal("Überfälle", "payday-loans", "Kreditbüros ausgeraubt", 7, "Kasse und Safe im Hinterzimmer."),
  goal(
    "Überfälle",
    "smash-n-grabs",
    "Pfandhäuser und Juweliere",
    34,
    "Der Safe hinten gehört dazu.",
    { total: 35 },
  ),
  goal(
    "Überfälle",
    "stick-ups",
    "Kleine Läden überfallen",
    50,
    "Kioske, Imbisse und Getränkeläden.",
    { total: 91 },
  ),
  goal(
    "Überfälle",
    "marked-bills",
    "Markiertes Geld verkauft",
    250_000,
    "Beute aus Banken und Kreditbüros.",
    { money: true },
  ),
  goal(
    "Überfälle",
    "fenced-vehicles",
    "Autos verkauft",
    200_000,
    "Randys Wunschliste bringt am meisten.",
    { money: true },
  ),
  goal("Überfälle", "narcotics", "Drogen verkauft", 100_000, "Aus Gang-Verstecken und Flamingos.", {
    money: true,
  }),
  goal("Überfälle", "jewelry", "Schmuck verkauft", 100_000, "Beute vom Juwelier.", { money: true }),

  goal("Sammeln", "cards", "Kartensets vollständig", 15, "480 Karten in 18 Sets.", { total: 18 }),
  goal("Sammeln", "waink", "WAiNK-Orte gescannt", 100, "Zu Fuß hingehen und das Handy zücken.", {
    total: 108,
  }),
  goal(
    "Sammeln",
    "flamingos",
    "Kokain-Flamingos zerstört",
    100,
    "Kleine Figuren in ganz Leonida.",
    { total: 125 },
  ),
  goal("Sammeln", "underwater", "Funde unter Wasser", 33, "Hier zählt jeder einzelne."),
  goal("Sammeln", "magazines", "Zeitschriften und Bücher", 30, "Bücherregale zählen mit.", {
    total: 34,
  }),
  goal(
    "Sammeln",
    "styles",
    "Looks und Uhren freigeschaltet",
    70,
    "Stile aus Zeitschriften, Tattoos und Luxusuhren.",
    { total: 79 },
  ),
  goal("Sammeln", "kenton", "Kentons Schätze", 5, "Tauchplätze in den Keys.", { total: 7 }),
  goal("Sammeln", "playlists", "Besondere Playlists", 2, "Beide vollständig."),

  goal(
    "Aktivitäten",
    "optional-tasks",
    "Zusatzaufträge erledigt",
    100,
    "Kommt beim Spielen fast von selbst.",
  ),
  goal(
    "Aktivitäten",
    "stunts",
    "Stunts geschafft",
    300,
    "Unter Brücken durchfliegen zählt am schnellsten.",
    { total: 397 },
  ),
  goal("Aktivitäten", "races", "Verschiedene Rennen gewonnen", 30, "Ein Sieg pro Rennen reicht.", {
    total: 40,
  }),
  goal("Aktivitäten", "race-gold", "Gold bei Rennaufgaben", 10, "Gegen die Uhr.", { total: 13 }),
  goal("Aktivitäten", "shooting", "Gold am Schießstand", 42, "Zwölf Schießstände."),
  goal("Aktivitäten", "drone-races", "Drohnen-Zeitrennen", 42, "14 Orte, je drei Strecken."),
  goal("Aktivitäten", "challenges", "Herausforderungen", 70, "Viele erledigen sich nebenbei.", {
    total: 80,
  }),
  goal("Aktivitäten", "basketball", "Körbe mit Treffer", 90, "Je Korb zählt ein Treffer.", {
    total: 100,
  }),
  goal(
    "Aktivitäten",
    "meditation",
    "Meditationsplätze",
    15,
    "Zu zweit zählt ein Platz als zwei Zusatzaufträge.",
    { total: 18 },
  ),
  goal(
    "Aktivitäten",
    "target-decks",
    "Brets Jagdlisten",
    15,
    "Die einzige Jagd, die für 100 % nötig ist.",
  ),
  goal("Aktivitäten", "pool", "Billard-Gegner besiegt", 5, "Einer nach dem anderen.", { total: 7 }),
  goal(
    "Aktivitäten",
    "video-games",
    "Videospiele gespielt",
    4,
    "Drei davon stehen in Jasons Haus.",
  ),
  goal("Aktivitäten", "minigolf", "Minigolfplätze gespielt", 2, "Einmal spielen genügt.", {
    total: 3,
  }),

  goal(
    "Entdecken",
    "vehicles",
    "Fahrzeuge gescannt",
    200,
    "Grundmodelle, auch Boote und Flugzeuge.",
    { total: 277 },
  ),
  goal("Entdecken", "animals", "Tiere beobachtet", 100, "Fernglas genügt, jagen ist nicht nötig.", {
    total: 255,
  }),
  goal("Entdecken", "weapons", "Waffen gefunden", 50, "Ohne besondere Einzelstücke.", {
    total: 66,
  }),
]);

export const GTA6_GOAL_COUNT = GTA6_GOALS.length + 1;

export const GTA6_GUIDE_SOURCES = Object.freeze([
  {
    label: "PowerPyx: Missionen",
    url: "https://www.powerpyx.com/gta-6-full-walkthrough-all-missions/",
  },
  {
    label: "PowerPyx: 100-%-Liste und Fahrzeuge",
    url: "https://www.powerpyx.com/gta-6-100-completion-checklist-guide/",
  },
  { label: "GTA Playbook: Kapitel und Startorte", url: "https://gtaplaybook.com/gta6/missions/" },
  { label: "AlcastHQ: Trophäen", url: "https://alcasthq.com/gta-6-trophy-list/" },
]);
