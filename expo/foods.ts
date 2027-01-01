/** Rounded guide values for everyday food. Kept in the app, so nothing has to be sent anywhere. */
export type Food = {
  id: string;
  name: string;
  /** Per 100 g or 100 ml. */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** What one piece, glass or plate weighs. */
  portion: number;
  portionName: string;
  /** Other words people write for it. */
  words: readonly string[];
};

// name | kcal | protein | carbs | fat | portion | portion name | other words
const TABLE = `
Apfel|52|0.3|11.4|0.4|150|Stück|äpfel
Banane|93|1.1|20|0.3|120|Stück|bananen
Birne|55|0.5|12.4|0.3|160|Stück|birnen
Orange|47|0.9|9.2|0.2|160|Stück|orangen,apfelsine
Mandarine|50|0.7|10.1|0.3|60|Stück|mandarinen,clementine,clementinen
Kiwi|61|1|10.8|0.6|75|Stück|kiwis
Weintrauben|70|0.7|15.6|0.3|125|Handvoll|trauben
Erdbeeren|32|0.8|5.5|0.4|150|Handvoll|erdbeere
Blaubeeren|46|0.6|7.4|0.6|125|Handvoll|heidelbeeren,blaubeere
Himbeeren|34|1.3|4.8|0.3|125|Handvoll|himbeere
Ananas|55|0.5|12.4|0.2|125|Portion|
Mango|60|0.6|12.8|0.4|200|Stück|mangos
Wassermelone|37|0.6|8.3|0.2|250|Stück|melone
Avocado|160|1.4|3.6|15|140|Stück|avocados
Tomate|18|1|2.6|0.2|100|Stück|tomaten
Gurke|12|0.6|1.8|0.2|150|Portion|gurken,salatgurke
Paprika|37|1.3|6.4|0.5|150|Stück|paprikas
Möhre|39|0.8|6.8|0.2|80|Stück|möhren,karotte,karotten
Brokkoli|34|3.8|2.7|0.2|200|Portion|broccoli
Spinat|23|2.8|0.6|0.4|150|Portion|
Zucchini|19|1.6|2|0.4|200|Stück|
Mais|87|3.2|15.7|1.2|80|Portion|
Erbsen|82|6.6|12.3|0.5|100|Portion|
Salat|14|1.2|1.1|0.2|80|Schüssel|blattsalat,kopfsalat,gemischter salat
Zwiebel|28|1.2|4.9|0.3|80|Stück|zwiebeln
Pilze|22|3.1|0.6|0.3|100|Portion|champignons
Kartoffeln|73|2|15|0.1|200|Portion|kartoffel,salzkartoffeln,pellkartoffeln
Kartoffelpüree|85|2|12.5|2.9|200|Portion|püree,kartoffelbrei
Bratkartoffeln|125|2.2|16|5.5|200|Portion|
Süßkartoffel|86|1.6|17|0.1|200|Stück|süßkartoffeln
Pommes|290|3.6|36|14|150|Portion|pommes frites,fritten
Reis, gekocht|128|2.7|28|0.3|200|Portion|reis
Nudeln, gekocht|150|5.3|30|0.9|250|Portion|nudeln,pasta,spaghetti,penne
Vollkornnudeln, gekocht|140|5.8|26|1.1|250|Portion|vollkornnudeln,vollkornpasta
Couscous, gekocht|112|3.8|22|0.2|200|Portion|couscous
Bulgur, gekocht|95|3.1|18|0.2|200|Portion|bulgur
Quinoa, gekocht|120|4.4|19|1.9|200|Portion|quinoa
Haferflocken|370|13.5|59|7|50|Portion|hafer,porridge,oats
Müsli|370|10|60|8|60|Portion|
Cornflakes|378|7|84|0.9|40|Portion|
Brot|230|7.5|44|1.4|50|Scheibe|graubrot,mischbrot
Vollkornbrot|205|7|38|1.6|50|Scheibe|schwarzbrot
Toast|260|8|48|3.5|25|Scheibe|toastbrot
Brötchen|270|9|54|1.6|55|Stück|semmel,semmeln,schrippe
Brezel|275|8.5|52|3.5|85|Stück|brezeln,laugenbrezel,breze
Croissant|405|8|43|22|60|Stück|croissants
Wrap|300|8|50|7|60|Stück|wraps,tortilla,tortillas
Reiswaffel|385|8|81|3|8|Stück|reiswaffeln
Milch|64|3.4|4.8|3.5|200|Glas|vollmilch
Fettarme Milch|47|3.5|4.9|1.5|200|Glas|
Haferdrink|45|1|7|1.4|200|Glas|hafermilch
Sojadrink|38|3.3|1.9|1.9|200|Glas|sojamilch
Joghurt|64|3.6|4.7|3.6|150|Becher|naturjoghurt,jogurt
Griechischer Joghurt|120|5|3.8|9.8|150|Portion|
Skyr|63|11|4|0.2|150|Portion|
Magerquark|67|12|4|0.2|250|Portion|quark
Hüttenkäse|98|12.5|2.7|4.3|200|Becher|körniger frischkäse
Käse|350|25|0.1|28|30|Scheibe|gouda,emmentaler,edamer
Mozzarella|250|18.5|1|19|125|Kugel|
Feta|265|16|1|22|50|Portion|schafskäse,hirtenkäse
Frischkäse|250|6|3.5|23|25|Portion|
Butter|740|0.7|0.6|82|10|Portion|margarine
Ei|150|12.5|0.7|11|58|Stück|eier,rührei,spiegelei,spiegeleier
Hähnchenbrust|110|23.5|0|1.3|150|Stück|hähnchen,hühnchen,huhn,hähnchenbrustfilet
Putenbrust|107|24|0|1|150|Stück|pute,putenfleisch
Rinderhack|220|20|0|15|125|Portion|hackfleisch,hack
Rindersteak|125|22|0|4|200|Stück|steak,rindfleisch
Schweineschnitzel, paniert|230|18|14|11|180|Stück|schnitzel
Schinken|115|20|1|3.5|20|Scheibe|kochschinken
Salami|380|20|1|33|10|Scheibe|
Wurst|290|13|1|26|30|Portion|aufschnitt,leberwurst
Bratwurst|290|13|1|26|120|Stück|bratwürste
Currywurst|225|10|9|17|200|Portion|
Lachs|200|20|0|13|150|Stück|lachsfilet
Thunfisch aus der Dose|110|25|0|1|130|Dose|thunfisch
Fischstäbchen|200|12|18|9|30|Stück|
Garnelen|85|19|0.5|0.8|100|Portion|shrimps
Tofu|125|13|1.5|7.5|150|Portion|
Linsen, gekocht|110|9|17|0.5|200|Portion|linsen
Kichererbsen, gekocht|130|7.5|17|2.5|150|Portion|kichererbsen
Kidneybohnen|105|7.5|15|0.6|125|Portion|bohnen
Hummus|280|7.5|12|21|50|Portion|
Mandeln|610|24|6|53|25|Handvoll|mandel
Walnüsse|700|16|6|68|25|Handvoll|walnuss
Erdnüsse|600|26|10|50|25|Handvoll|erdnuss
Nüsse|630|18|13|55|25|Handvoll|studentenfutter
Erdnussbutter|620|25|13|51|20|Esslöffel|erdnussmus
Olivenöl|820|0|0|91|10|Esslöffel|öl,rapsöl
Marmelade|250|0.4|60|0.2|20|Portion|konfitüre
Honig|325|0.4|80|0|20|Portion|
Nuss-Nougat-Creme|540|6|57|31|20|Portion|schokocreme
Zucker|400|0|100|0|4|Teelöffel|
Ketchup|105|1.2|24|0.1|20|Portion|
Mayonnaise|720|1|2|79|20|Portion|mayo
Pizza|250|10.5|30|9.5|350|Stück|pizzen,salamipizza,margherita
Döner|215|11|20|10|350|Stück|döner kebab,kebab
Burger|255|13|24|12|220|Stück|hamburger,cheeseburger
Chicken Nuggets|255|15|17|14|18|Stück|nuggets
Lasagne|140|7.5|12|7|350|Portion|
Spaghetti Bolognese|130|6.5|16|4|400|Teller|bolognese
Chili con Carne|105|7.5|8.5|4.3|350|Teller|chili
Curry mit Reis|135|7|17|4|400|Teller|curry
Sushi|145|5.5|26|2|30|Stück|
Suppe|45|2|5|1.8|300|Teller|gemüsesuppe
Pfannkuchen|205|7|26|8|80|Stück|eierkuchen,pancake,pancakes
Schokolade|540|7|56|31|20|Riegel|schoki
Zartbitterschokolade|520|8|40|35|20|Riegel|dunkle schokolade
Gummibärchen|340|7|77|0.2|25|Handvoll|gummibären
Chips|535|6|50|34|30|Handvoll|kartoffelchips
Keks|480|6.5|65|21|10|Stück|kekse,plätzchen
Kuchen|350|5|45|17|100|Stück|
Donut|420|5|48|23|60|Stück|donuts
Eis|200|3.5|23|10.5|60|Kugel|eiscreme
Popcorn|390|11|65|6|30|Schale|
Proteinriegel|360|33|33|11|50|Stück|eiweißriegel
Müsliriegel|420|7|62|15|25|Stück|
Proteinpulver|380|78|7|5|30|Portion|whey,eiweißpulver,proteinshake,eiweißshake
Wasser|0|0|0|0|250|Glas|mineralwasser
Kaffee|2|0.2|0.3|0|200|Tasse|espresso
Cappuccino|38|2|3.2|1.9|200|Tasse|milchkaffee,latte macchiato
Tee|1|0|0.2|0|200|Tasse|
Cola|42|0|10.6|0|330|Dose|limonade,limo
Cola ohne Zucker|0.3|0|0|0|330|Dose|cola zero,cola light
Apfelsaft|46|0.1|11|0.1|200|Glas|saft
Orangensaft|44|0.7|9|0.2|200|Glas|o-saft
Apfelschorle|25|0.1|6|0|250|Glas|schorle
Energydrink|46|0|11|0|250|Dose|energy
Bier|43|0.5|3.1|0|500|Glas|
Wein|80|0.1|2.6|0|200|Glas|rotwein,weißwein
`;

export const FOODS: readonly Food[] = TABLE.trim()
  .split("\n")
  .map((line) => {
    const [name, kcal, protein, carbs, fat, portion, portionName, words] = line.split("|");
    return {
      id: name.toLowerCase(),
      name,
      kcal: +kcal,
      protein: +protein,
      carbs: +carbs,
      fat: +fat,
      portion: +portion,
      portionName,
      words: words ? words.split(",") : [],
    };
  });

const plain = (text: string) =>
  text
    .toLocaleLowerCase("de")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const NAMES = FOODS.map((food) => ({ food, names: [food.name, ...food.words].map(plain) }));

/** The best matches first: the whole word, then its start, then anywhere inside. */
export function findFoods(query: string, limit = 8): Food[] {
  const wanted = plain(query);
  if (!wanted) return [];
  const found: { food: Food; rank: number }[] = [];
  for (const { food, names } of NAMES) {
    let rank = 9;
    for (const name of names) {
      if (name === wanted) rank = Math.min(rank, 0);
      else if (name.startsWith(wanted)) rank = Math.min(rank, 1);
      else if (name.includes(` ${wanted}`)) rank = Math.min(rank, 2);
      else if (wanted.length > 2 && name.includes(wanted)) rank = Math.min(rank, 3);
    }
    if (rank < 9) found.push({ food, rank });
  }
  return found
    .sort((a, b) => a.rank - b.rank || a.food.name.length - b.food.name.length)
    .slice(0, limit)
    .map(({ food }) => food);
}

const NUMBERS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  einem: 1,
  halbe: 0.5,
  halber: 0.5,
  halbes: 0.5,
  halben: 0.5,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
};
const WEIGHTS: Record<string, number> = {
  g: 1,
  gramm: 1,
  kg: 1000,
  ml: 1,
  cl: 10,
  l: 1000,
  liter: 1000,
  el: 12,
  tl: 4,
};
/** Words that only say how something was put, not what it was. */
const FILLERS = new Set(
  "stück scheibe scheiben glas gläser tasse tassen teller schüssel portion portionen handvoll dose dosen becher kugel kugeln riegel packung von vom etwas bisschen der die das den dem".split(
    " ",
  ),
);

export type FoodAmount = { food: Food; grams: number };
export type ReadMeal = { found: FoodAmount[]; unknown: string[] };

/** Reads „2 Brötchen mit Käse und 200 g Quark“. What it does not know is named, never guessed. */
export function readMeal(text: string): ReadMeal {
  const found: FoodAmount[] = [];
  const unknown: string[] = [];
  const parts = text
    // A comma inside a number stays one, every other one starts something new.
    .replace(/(\d),(\d)/g, "$1.$2")
    .split(/\s*(?:[,;+\n]|\bund\b|\bmit\b|\bdazu\b)\s*/i);
  for (const part of parts) {
    const words = part
      .replace(/(\d)\s*(?=[a-zäöü])/gi, "$1 ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    let count: number | null = null;
    let weight: number | null = null;
    const rest: string[] = [];
    for (const word of words) {
      const low = word.toLocaleLowerCase("de").replace(/\.$/, "");
      const number = /^\d+(?:\.\d+)?$/.test(low) ? Number(low) : NUMBERS[low];
      if (number !== undefined && !rest.length) count = (count ?? 1) * number;
      else if (WEIGHTS[low] && count !== null && !rest.length) weight = WEIGHTS[low];
      else if (!FILLERS.has(low)) rest.push(word);
    }
    if (!rest.length) continue;
    const food = exactFood(rest.join(" "));
    if (!food) unknown.push(rest.join(" "));
    else
      found.push({
        food,
        grams: Math.min(5000, Math.max(1, Math.round((count ?? 1) * (weight ?? food.portion)))),
      });
  }
  return { found, unknown };
}

function exactFood(words: string): Food | null {
  const wanted = plain(words);
  const exact = NAMES.find(({ names }) => names.includes(wanted));
  if (exact) return exact.food;
  // „gekochter Reis“, „rote Paprika“: the last word is what it is.
  const last = wanted.split(" ").at(-1)!;
  return last === wanted ? null : (NAMES.find(({ names }) => names.includes(last))?.food ?? null);
}
