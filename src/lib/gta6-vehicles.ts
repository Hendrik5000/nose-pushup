import type { Gta6VehicleClass } from "./gta6-catalog";

/**
 * 230 Grundmodelle nach Klasse, wie sie das Spiel unter Fortschritt zählt.
 * Es fehlen die 47 Einsatz- und Nutzfahrzeuge, die der Hub nur als Zahl führt.
 */
export type Gta6VehicleGroup = {
  className: Gta6VehicleClass;
  label: string;
  models: readonly string[];
};

const list = (names: string) => Object.freeze(names.split("|"));

export const GTA6_VEHICLE_GROUPS: readonly Gta6VehicleGroup[] = Object.freeze([
  {
    className: "Supersportwagen",
    label: "Supersportwagen",
    models: list(
      "’95 Grotti Cheetah|Progen Emerus|Piccia Furia|’96 Pegassi Infernus|Grotti Itali RSX|Pegassi Tempesta|Truffade Thrax|Pegassi Vitello|Granforma Zorrusso",
    ),
  },
  {
    className: "Sportwagen",
    label: "Sportwagen",
    models: list(
      "Bravado Banshee|Grotti Carbonizzare|Pfister Comet S2|’88 Pfister Comet|Invetero Coquette|Invetero Coquette D10|Pfister Growler|’64 Declasse Mamba GT|Pfister Neon|Benefactor Schafter V12|’85 Übermacht Sentinel|Emperor Sultan|Reynolds Kit Car",
    ),
  },
  {
    className: "Muscle Car",
    label: "Muscle Cars",
    models: list(
      "’65 Albany Buccaneer|’55 Declasse Bobcat 500|’72 Declasse Tulip|’65 Dundreary Chino|’64 Invetero Coquette|Vapid Dominator|Vapid Dominator ASP|Vapid Dominator GT|’65 Vapid Dominator|’59 Albany Devanity|’70 Vapid Ganado|Bravado Gauntlet Hellfire|’69 Bravado Gauntlet Custom|’50 Albany Hermes|’77 Albany Manana|’77 Imponte Phoenix|’72 Declasse Picador|’56 Vapid Slamvan|’68 Classique Stallion|’78 Declasse Tulip M-100|’74 Declasse Vamos|Declasse Vigero ZX Convertible|’67 Declasse Yosemite|’55 Vapid Stanier|’72 Schyster Deviant|’67 Sirius Transgressor",
    ),
  },
  {
    className: "Coupé",
    label: "Coupés",
    models: list(
      "Declasse Akane|Übermacht Apoc|’93 Dundreary Arcturus|’85 Dinka Blista|Übermacht Cypher|Obey 8F Drafter|’90 Annis Elegy|Fathom FR36|’85 Karin Futo|’32 Vapid Hustler|’90 Willard Lasso|Ascot Paragon|Maibatsu Penumbra|’97 Maibatsu Penumbra FF|’82 Imponte Ruiner|Benefactor Schutzen|Emperor Vectre|Buckingham Windsor Drop",
    ),
  },
  {
    className: "Limousine",
    label: "Limousinen",
    models: list(
      "Obey Animus|Karin Asterope GZ|Bravado Bogan|’07 Bravado Buffalo|’19 Bravado Buffalo|Dinka Chavos XS|’85 Albany Emperor|’98 Karin Feroci|BF Greta|’92 Willard Grouse|’80 Declasse Impaler|’29 Declasse Impaler|’95 Declasse Impaler SZ|Karin Intruder|Ocelot Jugular|Vapid Lowline|’71 Declasse Parkland|Schyster PMP 700|Albany Primo|Coil Raiden|Benefactor Schafter S|’98 Vapid Stanier|Vapid Stanier G2|Dinka Sugoi|’61 Sirius Sungrazer|Obey Tailgater S|Willard Transient|Albany V-STR|’85 Schyster Woodland",
    ),
  },
  {
    className: "SUV",
    label: "SUVs",
    models: list(
      "Vapid Aleutian|Karin Allander|Pfister Astron|Gallivanter Baller|Gallivanter Baller ST-D|Albany Cavalcade XL|’82 Canis Crawler|Bravado Dorado|Benefactor Dubsta|Declasse Granger|Declasse Granger 3600LX|Bravado Gresley XT|’95 Annis Hellion|Buckingham Jubilee|Canis Kamacho|Dundreary Landstalker XL|Canis Mesa|Vapid Montagne|Vapid Montagne XL|Übermacht Rebla GTS|Pegassi Toros|Benefactor XLS|’70 Vapid Riata",
    ),
  },
  {
    className: "Geländewagen",
    label: "Geländewagen",
    models: list(
      "’77 BF Bandito|’67 Vapid Dominator Buggy|MER-CAN Blast|’73 BF Injection|Vapid Marshall|MER-CAN Outlaw|Bravado Swamp Blaster|HVY Wastelander",
    ),
  },
  {
    className: "Pickup",
    label: "Pickups",
    models: list(
      "Bravado Bison|Bravado Bison 1800|Bravado Bison 3800|’95 Bravado Bison 900|’84 Declasse Bobcat XL|Vapid Caracara 4×4|Karin Contender|Vapid Montagne Pickup|’86 Declasse Rancher|’84 Karin Rebel|Vapid Reclaimer|’70 Vapid Reclaimer|Vapid Riata|Vapid Sandking XL|Vapid Sandking XT|’81 Declasse Walton|Declasse Yosemite 1500",
    ),
  },
  {
    className: "Van",
    label: "Vans",
    models: list(
      "Brute Boxville|’98 Declasse Burrito|’78 Osprey Journey|’83 Willard Moocher|Vapid Rumpo|Vapid Shifter|Vapid Shuttle|Bravado Sojourn|Vapid Speedo|Benefactor Spritz|’95 Willard Trotter|Karin Vivanite|’74 Bravado Youga|’79 Bravado Youga XL",
    ),
  },
  {
    className: "Motorrad",
    label: "Zweiräder",
    models: list(
      "Endurex Aerobike|Principe Alvino V1|Western Zombie Bobber|Maibatsu Boomazoom|Bravado Aphid|LCC Avarus|Tuff BMX|Nagasaki Carbon RS|’72 Western Cliffhanger|Walter Cruiser|Walter Crusher|Dinka Double-T|Shift-E Fan-E|’72 Dinka Enduro|Del Perro Erode|Principe Esskey|Übermacht FCR 1000|Principe Lectro|Walter Lombike|Maibatsu Manchez|Western Nightblade|Nagasaki Nimbe|Taci Ragno|Maibatsu Sanchez|Del Perro Scorcher|Nagasaki SFB 1000|Western Sovereign 107|Nagasaki Street Blazer|Dinka Versus",
    ),
  },
  {
    className: "Boot",
    label: "Boote",
    models: list(
      "Airgator Airboat 09|Seashark Azure|Blade 500|Calder CB69|Clario|Dingus Como|Rugger Cretacean|Calder Dibnah|Hulls Flatdeck|Rugger Fortune|Rugger Hemming|Seashark Hydroblast|Crest Kayak|Calder Marquis|Dingus Nepa|Hulls Pontoon|Lure Predator L20S|Lure Predator L35P|Rugger Rhode|Bombora S23 CSS|Hulls Sea Enchantress|Seashark Sedna|Calder Shasa|Speeder 700 GT|Shitzu Squalo|Nagasaki Tao|Calder Torlan|Calder Yakuruna",
    ),
  },
  {
    className: "Flugzeug",
    label: "Flugzeuge und Hubschrauber",
    models: list(
      "Bottcher 015A|Bottcher 020|Lapwing 300-H|Decker Crake|Mammoth Dodo|Bottcher Duster|Lapwing Mallard|Lapwing Mammatus|Buckingham Maverick|Lapwing Nimbus|Nagasaki Sea Sparrow|Buckingham Shamal|Lapwing Streamer 216-C|Buckingham Supervolito|Buckingham Swift|Buckingham Volatus",
    ),
  },
]);

export const GTA6_VEHICLE_MODELS: readonly string[] = Object.freeze(
  GTA6_VEHICLE_GROUPS.flatMap(({ models }) => models),
);

/** Kleinschreibung ohne Jahreszahl und Akzente, damit „banshee“ auch trifft. */
export function vehicleSearchKey(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[’']/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function gta6VehicleClassOf(name: string): Gta6VehicleClass | null {
  const key = vehicleSearchKey(name);
  if (!key) return null;
  return (
    GTA6_VEHICLE_GROUPS.find(({ models }) =>
      models.some((model) => vehicleSearchKey(model) === key),
    )?.className ?? null
  );
}

export function searchGta6Vehicles(query: string, limit = 6) {
  const words = vehicleSearchKey(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const hits: { name: string; className: Gta6VehicleClass }[] = [];
  for (const { className, models } of GTA6_VEHICLE_GROUPS) {
    for (const name of models) {
      const key = vehicleSearchKey(name);
      if (!words.every((word) => key.includes(word))) continue;
      hits.push({ name, className });
      if (hits.length === limit) return hits;
    }
  }
  return hits;
}

const paints = [
  "#e8487f",
  "#1f9aa8",
  "#e79a2f",
  "#5b63d3",
  "#c8403c",
  "#3f9b62",
  "#8a4bb8",
  "#4f86c6",
];

/** Dieselbe Farbe für dasselbe Auto, ohne sie speichern zu müssen. */
export function vehiclePaint(key: string) {
  let sum = 0;
  for (const letter of key) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return paints[sum % paints.length];
}
