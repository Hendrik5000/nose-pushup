/** Sorts a shopping list the way one walks through a shop. */
const AISLES = [
  [
    "Obst & Gemüse",
    "apfel äpfel birne banane orange zitrone limette traube beere erdbeere himbeere kirsch pfirsich mango ananas avocado melone kiwi tomate gurke salat karotte möhre kartoffel zwiebel knoblauch paprika brokkoli blumenkohl spinat pilz champignon lauch zucchini aubergine kürbis kohl ingwer kräuter basilikum petersilie obst gemüse radieschen mais",
  ],
  [
    "Brot & Gebäck",
    "brot brötchen toast baguette croissant brezel wrap tortilla fladenbrot kuchen",
  ],
  [
    "Kühlregal",
    "milch butter margarine käse quark joghurt jogurt sahne schmand ei eier mozzarella feta frischkäse skyr pudding tofu hummus hefe",
  ],
  [
    "Fleisch & Fisch",
    "fleisch hähnchen huhn pute hack rind schwein wurst schinken salami speck lachs fisch thunfisch garnele bratwurst",
  ],
  ["Tiefkühl", "tiefkühl tk eis pizza pommes fischstäbchen"],
  [
    "Vorrat",
    "nudel spaghetti pasta reis mehl zucker salz pfeffer gewürz öl essig ketchup senf mayo soße sauce dose bohne linse kichererbse haferflocken müsli cornflakes honig marmelade nutella nuss nüsse mandel backpulver vanille brühe kaffee tee kakao couscous",
  ],
  ["Süßes & Snacks", "schokolade chips keks gummibärchen bonbon riegel popcorn cracker süßigkeit"],
  ["Getränke", "wasser saft cola limo limonade bier wein sprudel energy schorle eistee"],
  [
    "Drogerie & Haushalt",
    "seife shampoo duschgel zahnpasta zahnbürste deo creme klopapier toilettenpapier küchenrolle taschentuch taschentücher waschmittel spülmittel müllbeutel schwamm putzmittel batterie windel pflaster alufolie backpapier rasierer",
  ],
] as const;
export const OTHER_AISLE = "Sonstiges";
export function aisleOf(name: string): string {
  const words = name.toLocaleLowerCase("de").split(/[^\p{L}]+/u);
  let best = OTHER_AISLE;
  let length = 0;
  for (const [aisle, list] of AISLES)
    for (const entry of list.split(" "))
      for (const word of words) {
        // "Tomaten" and "Vollmilch" count; short entries only as a whole word.
        const fits =
          word === entry ||
          (entry.length > 3 && (word.startsWith(entry) || word.endsWith(entry))) ||
          (entry.length > 3 &&
            [`${entry}n`, `${entry}s`, `${entry}e`].some((e) => word.endsWith(e)));
        if (fits && entry.length > length) {
          best = aisle;
          length = entry.length;
        }
      }
  return best;
}
export function byAisle<T extends { name: string }>(rows: readonly T[]): [string, T[]][] {
  const groups = new Map<string, T[]>(
    [...AISLES.map(([aisle]) => aisle), OTHER_AISLE].map((aisle) => [aisle, []]),
  );
  for (const row of rows) groups.get(aisleOf(row.name))!.push(row);
  return [...groups].filter(([, list]) => list.length);
}
/** "Milch, 6 Eier und Brot" are three things; "Obst und Gemüse" stays one. */
export function splitShopping(input: string): string[] {
  const parts = input
    .split(/\s*(?:,|;|\n)\s*/)
    .flatMap((part, index, all) =>
      index === all.length - 1 && !/obst und gemüse|salz und pfeffer/i.test(part)
        ? part.split(/\s+(?:und|sowie)\s+/i)
        : [part],
    )
    .map((part) => part.replace(/^(?:und|noch|bitte)\s+/i, "").trim())
    .filter(Boolean);
  return [...new Set(parts.map((part) => part[0].toLocaleUpperCase("de") + part.slice(1)))];
}
