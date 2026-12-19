import { useRef, useState } from "react";
import { Building2, Factory, Mountain, Palmtree, Waves, Hotel, ExternalLink } from "lucide-react";
import { places, searchPlaces, type Place } from "@/lib/gta6-places";
import "./place-explorer.css";

const symbols: Record<string, typeof Building2> = {
  "vice-city": Building2,
  "leonida-keys": Palmtree,
  grassrivers: Waves,
  "port-gellhorn": Hotel,
  ambrosia: Factory,
  kalaga: Mountain,
  "ocean-beach": Waves,
  "little-cuba": Building2,
  "tisha-wocka": Hotel,
  "vc-port": Waves,
};
const categories = ["Alle", ...new Set(places.map((p) => p.category))];

export function PlaceExplorer({
  initialQuery = "",
  inMira = false,
}: {
  initialQuery?: string;
  inMira?: boolean;
}) {
  return <Explorer key={initialQuery} start={initialQuery} inMira={inMira} />;
}

function Explorer({ start, inMira }: { start: string; inMira: boolean }) {
  const [query, setQuery] = useState(start);
  const searchInput = useRef<HTMLInputElement>(null);
  const endComparison = useRef<HTMLButtonElement>(null);
  const [category, setCategory] = useState("Alle");
  const [pinned, setPinned] = useState<Place[]>([]);
  const { matches, fuzzy } = searchPlaces(query);
  const comparing = pinned.length === 2;
  const results = comparing
    ? pinned
    : matches.filter((p) => category === "Alle" || p.category === category);
  function search(value: string, filter = "Alle") {
    setCategory(filter);
    setQuery(value);
    if (comparing) setPinned([]);
  }
  return (
    <section className="place-explorer" aria-label="Orte in Leonida">
      <h2 className="font-semibold text-lg">Leonida entdecken</h2>
      <input
        ref={searchInput}
        type="search"
        aria-label="GTA-VI-Orte suchen"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Ort oder Stichwort"
      />
      <div role="group" aria-label="Kategorien">
        {categories.map((c) => (
          <button type="button" key={c} aria-pressed={category === c} onClick={() => search("", c)}>
            {c}
          </button>
        ))}
      </div>
      <p role="status">
        {comparing
          ? "Direktvergleich"
          : pinned.length
            ? pinned[0].name + " ausgewählt · Zweiten Ort wählen"
            : fuzzy
              ? "Ähnliche Orte – meintest du …?"
              : results.length === 1
                ? "1 Ort"
                : results.length
                  ? results.length + " Orte"
                  : "Kein bekannter Ort gefunden. Versuche es mit …"}
      </p>
      {!!pinned.length && (
        <button
          ref={endComparison}
          type="button"
          onClick={() => {
            setPinned([]);
            searchInput.current?.focus();
          }}
        >
          Vergleich beenden
        </button>
      )}
      {!results.length && (
        <div role="group" aria-label="Vorschläge">
          {places.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => {
                search(p.name);
                searchInput.current?.focus();
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="place-results">
        {results.map((place) => {
          const Icon = symbols[place.slug];
          const active = pinned.includes(place);
          return (
            <article key={place.slug}>
              <header>
                <Icon aria-hidden="true" size={26} />
                <div>
                  <small>{place.category}</small>
                  <h3 className="font-semibold">{place.name}</h3>
                </div>
              </header>
              <p>{place.detail}</p>
              <small>Redaktionsstand 19.12.2026 · Keine bestätigte Kartenposition hinterlegt</small>
              {place.spoiler && (
                <details>
                  <summary className="cursor-pointer py-3">Storyhinweis zu Jason</summary>
                  <p>{place.spoiler}</p>
                </details>
              )}
              <a
                href={
                  "https://www.rockstargames.com/VI/de-DE/only-in-leonida/" +
                  (place.source ?? place.slug)
                }
                target="_blank"
                rel="noopener noreferrer"
                aria-label={place.name + " bei Rockstar Games (neuer Tab)"}
              >
                Rockstar Games <ExternalLink size={14} aria-hidden="true" />
              </a>
              {inMira && (
                <a
                  href={"/gta6#map?place=" + encodeURIComponent(place.name)}
                  aria-label={place.name + " im Hub öffnen"}
                >
                  Im Hub öffnen
                </a>
              )}
              {!comparing && (
                <button
                  type="button"
                  aria-label={place.name + " vergleichen"}
                  aria-pressed={active}
                  onClick={() => {
                    setPinned(active ? [] : [...pinned, place]);
                    if (!active) search("");
                    if (!active && pinned.length) endComparison.current?.focus();
                    else searchInput.current?.focus();
                  }}
                >
                  {active ? "Ausgewählt" : "Vergleichen"}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
