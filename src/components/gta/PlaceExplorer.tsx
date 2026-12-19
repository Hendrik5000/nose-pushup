import { useRef, useState } from "react";
import {
  Building2,
  Factory,
  Mountain,
  Palmtree,
  Waves,
  Hotel,
  ExternalLink,
  ChevronRight,
  Search,
} from "lucide-react";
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
  const [openPlace, setOpenPlace] = useState(
    start.trim()
      ? (searchPlaces(start).matches.find((p) => p.name.toLowerCase() === start.toLowerCase())
          ?.slug ?? "")
      : "",
  );
  const [pinned, setPinned] = useState<Place[]>([]);
  const { matches, fuzzy } = searchPlaces(query);
  const comparing = pinned.length === 2;
  const results = comparing
    ? pinned
    : matches.filter((p) => category === "Alle" || p.category === category);
  function search(value: string, filter = category) {
    setCategory(filter);
    setQuery(value);
    if (comparing) setPinned([]);
  }
  return (
    <section
      className="place-explorer"
      data-mira={inMira || undefined}
      aria-label="Orte in Leonida"
    >
      <h2 className="place-heading">Leonida entdecken</h2>
      <div className="place-search-bar">
        <label className="place-search-field">
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchInput}
            type="search"
            aria-label="GTA-VI-Orte suchen"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Ort suchen"
          />
        </label>
        <select
          aria-label="Ortskategorie filtern"
          value={category}
          onChange={(e) => search(query, e.target.value)}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "Alle" ? "Alle Orte" : c === "Stadtteile & Ziele" ? "Stadtteile" : c}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="place-result-status">
        {comparing
          ? "Direktvergleich"
          : pinned.length
            ? pinned[0].name + " ausgewählt · Zweiten Ort wählen"
            : fuzzy && results.length > 0
              ? "Ähnliche Orte – meintest du …?"
              : results.length === 1
                ? "1 Ort"
                : results.length
                  ? results.length + " Orte"
                  : "Kein bekannter Ort gefunden. Versuche es mit …"}
      </p>
      {!!pinned.length && (
        <button
          className="place-comparison-end"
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
        <div className="place-suggestions" role="group" aria-label="Vorschläge">
          {places.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => {
                search(p.name, "Alle");
                searchInput.current?.focus();
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="place-results" data-comparing={comparing || undefined}>
        {results.map((place) => {
          const Icon = symbols[place.slug];
          const active = pinned.includes(place);
          return (
            <article key={place.slug}>
              <details
                open={comparing || openPlace === place.slug}
                onToggle={(event) => {
                  if (!comparing && event.currentTarget.open) setOpenPlace(place.slug);
                  else if (!comparing)
                    setOpenPlace((current) => (current === place.slug ? "" : current));
                }}
              >
                <summary className="place-row">
                  <span className="place-icon">
                    <Icon aria-hidden="true" size={17} />
                  </span>
                  <span>
                    <span className="place-row-title">{place.name}</span>
                    <small className="place-category">{place.category}</small>
                  </span>
                  <ChevronRight className="place-chevron" aria-hidden="true" size={16} />
                </summary>
                <div className="place-detail">
                  <p>{place.detail}</p>
                  <small>Stand: 19.12.2026 · Keine bestätigte Kartenposition</small>
                  {place.spoiler && (
                    <details className="place-spoiler">
                      <summary>Storyhinweis zu Jason</summary>
                      <p>{place.spoiler}</p>
                    </details>
                  )}
                  <div className="place-detail-actions">
                    <a
                      href={
                        "https://www.rockstargames.com/VI/de-DE/only-in-leonida/" +
                        (place.source ?? place.slug)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={place.name + " bei Rockstar Games (neuer Tab)"}
                    >
                      Quelle <ExternalLink size={14} aria-hidden="true" />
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
                          if (!active) search("", "Alle");
                          if (!active && pinned.length)
                            requestAnimationFrame(() => endComparison.current?.focus());
                          else searchInput.current?.focus();
                        }}
                      >
                        {active ? "Ausgewählt" : "Vergleichen"}
                      </button>
                    )}
                  </div>
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
