export const activities = ["Alo Connect", "Mira Debate", "Mira Mysteries"] as const;
export type ActivityName = (typeof activities)[number];
export const cases = [
  {
    title: "Der verschwundene Rubin",
    story: "Um 21 Uhr verschwindet ein Rubin aus der verschlossenen Vitrine.",
    people: ["Ada · Kuratorin", "Ben · Fotograf", "Lea · Gast"],
    clues: [
      "Schloss intakt. Öffnung um 21 Uhr mit der einzigen Schlüsselkarte.",
      "Lea und Ben sind um 21 Uhr zusammen im Livestream auf dem Dach.",
      "Die Schlüsselkarte war den ganzen Abend an Adas Armband befestigt.",
    ],
    answer: 0,
    why: "Nur Ada hatte die Karte. Die anderen beiden haben ein gemeinsames Alibi.",
  },
  {
    title: "Sabotage im Studio",
    story: "Kurz vor der Premiere wurde die einzige Tonspur gelöscht.",
    people: ["Rio · Regie", "Kim · Schnitt", "Noa · Ton"],
    clues: [
      "Die Löschung erfolgte direkt am Schnittplatz, ohne Fernzugriff.",
      "Der Raum ist nur per Fingerabdruck zugänglich.",
      "Das Zugangsprotokoll zeigt zur Tatzeit ausschließlich Kim im Raum.",
    ],
    answer: 1,
    why: "Nur Kim war am Schnittplatz. Ein Fernzugriff war ausgeschlossen.",
  },
];
