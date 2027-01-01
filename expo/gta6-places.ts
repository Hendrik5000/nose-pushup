export const places = [
  {
    name: "Vice City",
    slug: "vice-city",
    category: "Stadt",
    aliases: ["vc"],
    detail:
      "Am Ocean Beach stehen Art-déco-Hotels am weißen Sandstrand. Little Cuba ist für seine Bäckereien bekannt.",
  },
  {
    name: "Leonida Keys",
    slug: "leonida-keys",
    category: "Inseln",
    aliases: ["keys", "insel", "inselgruppe", "archipel"],
    detail: "Die Keys sind eine tropische Inselgruppe.",
    spoiler: "Hier arbeitet Jason für lokale Drogenschmuggler.",
  },
  {
    name: "Grassrivers",
    slug: "grassrivers",
    category: "Natur",
    aliases: ["sumpf", "sümpfe", "sumpfgebiet", "mangroven", "alligatoren"],
    detail: "Zwischen den Mangroven im Feuchtgebiet leben Alligatoren.",
  },
  {
    name: "Port Gellhorn",
    slug: "port-gellhorn",
    category: "Stadt",
    aliases: ["gellhorn", "motels"],
    detail:
      "Günstige Motels und geschlossene Attraktionen erinnern an die Zeit, als hier mehr Urlauber zu Gast waren.",
  },
  {
    name: "Ambrosia",
    slug: "ambrosia",
    category: "Industrie",
    aliases: ["zucker", "raffinerie", "zuckerraffinerie"],
    detail: "Die Zuckerraffinerie von Allied Crystal ist ein wichtiger Arbeitgeber in Ambrosia.",
  },
  {
    name: "Mount Kalaga",
    slug: "kalaga",
    category: "Natur",
    aliases: [
      "kalaga",
      "mt kalaga",
      "mount kalaga national park",
      "nationalpark",
      "berg",
      "wald",
      "angeln",
      "jagd",
    ],
    detail:
      "An Leonidas Nordgrenze bietet Mount Kalaga Jagdgebiete, Angelplätze und Geländestrecken.",
  },
  {
    name: "Ocean Beach",
    slug: "ocean-beach",
    source: "vice-city",
    category: "Stadtteile & Ziele",
    aliases: ["strand", "art deco"],
    detail: "Am weißen Sandstrand von Vice City stehen pastellfarbene Art-déco-Hotels.",
  },
  {
    name: "Little Cuba",
    slug: "little-cuba",
    source: "vice-city",
    category: "Stadtteile & Ziele",
    aliases: ["bäckereien", "panaderías"],
    detail: "Rockstar stellt Little Cuba in Vice City mit seinen belebten Bäckereien vor.",
  },
  {
    name: "Tisha-Wocka",
    slug: "tisha-wocka",
    source: "vice-city",
    category: "Stadtteile & Ziele",
    aliases: ["flohmarkt", "flea market"],
    detail:
      "Auf dem Flohmarkt von Tisha-Wocka in Vice City werden nachgemachte Markenartikel angeboten.",
  },
  {
    name: "VC Port",
    slug: "vc-port",
    source: "vice-city",
    category: "Stadtteile & Ziele",
    aliases: ["hafen", "kreuzfahrtschiffe"],
    detail: "VC Port ist der Kreuzfahrthafen von Vice City.",
  },
];
export type Place = (typeof places)[number];

/** Ungefähre Lage auf der eigenen Skizze (LeonidaMap.tsx), in Einheiten der Zeichenfläche (480 × 470). */
const spots: Record<string, readonly [x: number, y: number]> = {
  "port-gellhorn": [66, 116],
  kalaga: [236, 62],
  ambrosia: [232, 196],
  grassrivers: [236, 300],
  "vice-city": [346, 268],
  "leonida-keys": [276, 424],
};

export const GTA6_REGIONS = places
  .filter(({ slug }) => slug in spots)
  .map((place) => ({ ...place, x: spots[place.slug][0], y: spots[place.slug][1] }));

/** Das Gebiet zu einem Ort; Stadtteile gehören zu ihrer Stadt. */
export function gta6RegionOf(name: string) {
  const place = places.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  const slug = place && "source" in place && place.source ? place.source : place?.slug;
  return GTA6_REGIONS.find((region) => region.slug === slug) ?? null;
}

export function mapPlace(hash: string) {
  const [route, params] = hash.split("?");
  return route === "#map" ? (new URLSearchParams(params).get("place") ?? "") : "";
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/ü/g, "ue")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Accept one insertion, deletion, replacement or adjacent transposition.
function near(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length < b.length) return near(b, a);
  let i = 0;
  while (i < b.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

export function searchPlaces(query: string) {
  const words = normalize(query.slice(0, 240));
  if (!words || words === "leonida") return { matches: places, fuzzy: false };
  const compact = words.replaceAll(" ", "");
  const ranked = places.map((place) => {
    const terms = [place.name, ...place.aliases, place.category].map(normalize);
    const score = Math.min(
      ...terms.map((term) => {
        const key = term.replaceAll(" ", "");
        if (key === compact) return 0;
        if (term === "vc" && /\bvc port\b/.test(words)) return 4;
        if ((" " + words + " ").includes(" " + term + " ")) return 1;
        if (key.startsWith(compact)) return 2;
        if (near(compact, key)) return 3;
        return 4;
      }),
    );
    return { place, score };
  });
  const best = Math.min(...ranked.map((entry) => entry.score));
  return {
    matches: ranked.filter(({ score }) => score < 4 && score === best).map(({ place }) => place),
    fuzzy: best === 3,
  };
}
