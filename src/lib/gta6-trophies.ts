/**
 * Alle 55 Trophäen (auf Xbox: Erfolge). Namen, Stufe und Punkte sind Fakten aus
 * den im Hub genannten Quellen, die Beschreibungen sind eigene Texte von Alo.
 * `hidden` steht für Trophäen, die auch das Spiel zunächst verdeckt.
 */

export type Gta6TrophyGrade = "Platin" | "Gold" | "Silber" | "Bronze";

export type Gta6Trophy = {
  id: string;
  name: string;
  grade: Gta6TrophyGrade;
  /** Punkte auf der Xbox. */
  points: number;
  text: string;
  hidden?: true;
  /** Ergibt sich aus einer abgehakten Hauptmission. */
  mission?: string;
  /** Ergibt sich aus einem Zähler der 100-%-Liste. */
  goal?: readonly [id: string, value: number];
};

const P = "Platin";
const G = "Gold";
const S = "Silber";
const Z = "Bronze";

type Link = Pick<Gta6Trophy, "mission" | "goal">;
const trophy = (
  name: string,
  grade: Gta6TrophyGrade,
  points: number,
  text: string,
  link: Link = {},
): Gta6Trophy => ({
  id: name
    .toLowerCase()
    .replace(/[’'.…!,*]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, ""),
  name,
  grade,
  points,
  text,
  ...link,
});

const open: readonly Gta6Trophy[] = [
  trophy("Vice Got a Price!", P, 0, "Alle anderen Trophäen freischalten."),
  trophy("A Long Road", G, 100, "100 % im Spiel erreichen."),
  trophy("Cunning Stunts", S, 40, "250 Stunts schaffen.", { goal: ["stunts", 250] }),
  trophy("Master of None", Z, 20, "Jede der neun Freizeitarten einmal ausprobieren."),
  trophy("The Shootist", S, 40, "Gold in allen 42 Schießstand-Aufgaben.", {
    goal: ["shooting", 42],
  }),
  trophy("Top Fun", Z, 15, "An allen 14 Orten ein Drohnenrennen gewinnen."),
  trophy("Earn Cash, Not Kudos", Z, 20, "20 verschiedene Rennen gewinnen.", {
    goal: ["races", 20],
  }),
  trophy("Baited My Tackle", Z, 10, "Cal beim Angeln schlagen."),
  trophy("Stick Fiddler", Z, 10, "Ein Videospiel im Spiel durchspielen."),
  trophy("Strangers & Freaks", S, 30, "Acht Auftragsreihen für Fremde abschließen."),
  trophy("Positive Mental Attitude", Z, 10, "An allen 18 Plätzen meditieren.", {
    goal: ["meditation", 18],
  }),
  trophy("Don’t Touch My Deck", S, 30, "Drei Kartensets vervollständigen.", { goal: ["cards", 3] }),
  trophy("You WAiNKer!", S, 30, "100 Orte mit WAiNK scannen.", { goal: ["waink", 100] }),
  trophy("One Last Thing", Z, 5, "50 Herausforderungen erledigen.", { goal: ["challenges", 50] }),
  trophy("Hot Together", Z, 20, "Zu zweit vier Fahndungssterne abschütteln."),
  trophy(
    "Retail Therapy",
    Z,
    20,
    "Zu zweit drei Läden hintereinander ausrauben, ohne die Fahndung zu verlieren.",
  ),
  trophy("Whip It Good", Z, 20, "100 Fahrzeuge entdecken.", { goal: ["vehicles", 100] }),
  trophy("Gunslinger", Z, 10, "Fünf Gegner in einem einzigen Fokus ausschalten."),
  trophy("Sneakthief", Z, 10, "Einen Juwelier unbemerkt ausrauben."),
  trophy("Maximum Withdrawal", S, 40, "Fünf Tresorräume ausrauben und entkommen.", {
    goal: ["vaults", 5],
  }),
  trophy("A Classic Blitz Play", Z, 10, "Einen Geldtransporter ausrauben und entkommen."),
  trophy("The Goodtime State", Z, 20, "Den Nebel von der ganzen Karte lösen."),
  trophy("Pest Control", Z, 20, "Bei jeder der neun Gangs ein Versteck ausrauben."),
  trophy("Dime on the Dollar", Z, 20, "250.000 $ markiertes Geld waschen.", {
    goal: ["marked-bills", 250_000],
  }),
  trophy("Treat Yo Self", Z, 15, "100.000 $ in Läden ausgeben."),
  trophy("Little Boxes", Z, 15, "Alle acht Garagen kaufen."),
  trophy("On the Spot", Z, 15, "Zehn Fahrzeuge in der App Scooter Bros anmelden."),
];

const hidden: readonly Gta6Trophy[] = [
  trophy("Just Like Paradise", Z, 5, "„Gone Fishing“ abschließen.", { mission: "gone-fishing" }),
  trophy("Paradise Lost", Z, 20, "Kapitel 1 abschließen.", { mission: "discharge-time" }),
  trophy("T**s Ass Drug Money", Z, 20, "Kapitel 2 abschließen.", { mission: "checking-out" }),
  trophy("Vice City, Baby!", Z, 20, "Kapitel 3 abschließen.", { mission: "the-cartel-heist" }),
  trophy("Top Of The World, Ma", Z, 20, "Kapitel 4 abschließen.", {
    mission: "starting-from-zero",
  }),
  trophy("You Gotta Know When to Get Off", G, 50, "Die letzte Mission abschließen.", {
    mission: "the-end-of-the-road",
  }),
  trophy("Trust", Z, 10, "„Breakfast Run“ abschließen.", { mission: "breakfast-run" }),
  trophy("Break the Bank", Z, 25, "„The Cartel Heist“ abschließen.", {
    mission: "the-cartel-heist",
  }),
  trophy("Family Matters", Z, 15, "„Child’s Play“ abschließen.", { mission: "childs-play" }),
  trophy("DWNFALL", Z, 15, "„Headliners“ abschließen.", { mission: "headliners" }),
  trophy("Hi-Jacked", Z, 25, "„VCIA Takedown“ abschließen.", { mission: "vcia-takedown" }),
  trophy("Snow Storm", Z, 25, "„Operation Savage Glory“ abschließen.", {
    mission: "operation-savage-glory",
  }),
  trophy("Road to Rehabilitation", Z, 15, "Andys letzten Auftrag abschließen (Lucia)."),
  trophy("This Was No Boat Accident", Z, 15, "Kentons letzten Auftrag abschließen."),
  trophy("The Lone Rider", Z, 15, "Billys letzten Auftrag abschließen."),
  trophy("Supply & Demand", Z, 20, "Randys Wunschliste komplett liefern."),
  trophy("Spin On This!", Z, 15, "Tyrones letzten Auftrag abschließen (Jason)."),
  trophy("Fair Game", Z, 15, "Ein besonderes Tier für Bret jagen."),
  trophy("Catch Me If You Can", Z, 10, "Am Flughafen VCIA ein Passagierflugzeug stehlen."),
  trophy("Challenging Tank", Z, 10, "In einem gestohlenen Panzer kämpfen."),
  trophy("In The Beginning…", Z, 5, "Einen Cocktail mit Aussicht am Ocean Beach trinken."),
  trophy("Capital Offense", Z, 5, "Mit einem Auto durch das Schaufenster eines Autohauses fahren."),
  trophy(
    "Let’s Go Bowling",
    Z,
    5,
    "In der Bowlingbahn von Port Gellhorn alle Wertsachen mitnehmen.",
  ),
  trophy("Personal Best", Z, 5, "Die Kraft von Jason und Lucia voll trainieren."),
  trophy("Actions Speak Louder", Z, 5, "500 Entscheidungen treffen, die dein Profil verändern."),
  trophy("Bad Luck, I Guess", Z, 5, "Die genaue Bedingung ist noch nicht bekannt."),
  trophy(
    "The Truth Is Out There",
    Z,
    5,
    "Nachts der Fremden bei der Begegnung mit dem UFO helfen.",
  ),
  trophy("Ten Pin", Z, 5, "Im Vorbeifahren mit einem Nahkampfschlag treffen."),
];

export const GTA6_TROPHIES: readonly Gta6Trophy[] = Object.freeze([
  ...open,
  ...hidden.map((entry): Gta6Trophy => ({ ...entry, hidden: true })),
]);

export const GTA6_TROPHY_GRADES: readonly Gta6TrophyGrade[] = Object.freeze([P, G, S, Z]);
