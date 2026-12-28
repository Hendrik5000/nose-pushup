import type { ReactNode } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { BrowserExtrasStore, BrowserPlace } from "@/lib/browser-extras";
import { browserAddressLabel } from "@/lib/browser-omnibox";
import { BrowserSiteMark } from "./BrowserSiteMark";

export const QUICK_LINKS: BrowserPlace[] = [
  {
    kind: "url",
    title: "Wikipedia",
    value: "https://de.m.wikipedia.org/wiki/Wikipedia:Hauptseite",
  },
  { kind: "url", title: "Tagesschau", value: "https://www.tagesschau.de" },
  { kind: "url", title: "heise online", value: "https://www.heise.de" },
  { kind: "url", title: "Krafttraining", value: "https://de.m.wikipedia.org/wiki/Krafttraining" },
];

/** Neuer Tab: ein Suchfeld, darunter nur, was man selbst gespeichert oder besucht hat. */
export function BrowserStart({
  search,
  extras,
  engine,
  onOpen,
  onShow,
}: {
  search: ReactNode;
  extras: BrowserExtrasStore;
  /** Suchmaschine, die jemand öffnen wollte und die sich nicht einbetten lässt. */
  engine: string | null;
  onOpen: (place: BrowserPlace) => void;
  onShow: (section: "bookmarks" | "reading" | "visits") => void;
}) {
  const favourites = extras.bookmarks.map((item): BrowserPlace => ({
    kind: "url",
    value: item.url,
    title: item.title,
  }));
  const tiles = favourites.length ? favourites.slice(-8) : QUICK_LINKS;
  const reading = extras.readingList.slice(-3).reverse();
  const recent = (extras.visits ?? []).slice(0, 5);

  return (
    <section className="alo-browser-home" aria-labelledby="alo-browser-home-title">
      <h1 id="alo-browser-home-title">Wohin geht’s?</h1>
      {search}
      {engine && (
        <p role="status" className="alo-browser-note">
          {engine} lässt sich hier nicht einbetten. Das Feld oben nutzt Alos eigene Suchdienste.{" "}
          <a href={`https://${engine}`} target="_blank" rel="noopener noreferrer">
            {engine} im neuen Tab öffnen <ExternalLink aria-hidden="true" />
          </a>
        </p>
      )}
      <div className="alo-browser-home-block">
        <h2>{favourites.length ? "Favoriten" : "Vorschläge"}</h2>
        {favourites.length > tiles.length && (
          <button type="button" onClick={() => onShow("bookmarks")}>
            Alle {favourites.length} <ChevronRight aria-hidden="true" />
          </button>
        )}
        <ul className="alo-browser-tiles">
          {tiles.map((place) => (
            <li key={place.value}>
              <button type="button" onClick={() => onOpen(place)} title={place.title}>
                <BrowserSiteMark place={place} />
                <span>{place.title.split(/\s[–—|·-]\s/)[0]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {reading.length > 0 && (
        <div className="alo-browser-home-block">
          <h2>Weiterlesen</h2>
          <button type="button" onClick={() => onShow("reading")}>
            Leseliste <ChevronRight aria-hidden="true" />
          </button>
          <PlaceList
            places={reading.map((item) => ({ kind: "url", value: item.url, title: item.title }))}
            onOpen={onOpen}
          />
        </div>
      )}
      {recent.length > 0 && (
        <div className="alo-browser-home-block">
          <h2>Zuletzt besucht</h2>
          <button type="button" onClick={() => onShow("visits")}>
            Verlauf <ChevronRight aria-hidden="true" />
          </button>
          <PlaceList places={recent} onOpen={onOpen} />
        </div>
      )}
      <p className="alo-browser-home-privacy">
        Öffentliche Seiten lädt Alo über externe Vorschau-Dienste. Links, die nach Zugang oder Konto
        aussehen, öffnen direkt in deinem Gerätebrowser.
      </p>
    </section>
  );
}

function PlaceList({
  places,
  onOpen,
}: {
  places: BrowserPlace[];
  onOpen: (place: BrowserPlace) => void;
}) {
  return (
    <ul className="alo-browser-rows">
      {places.map((place) => (
        <li key={`${place.kind} ${place.value}`}>
          <button type="button" className="alo-browser-row" onClick={() => onOpen(place)}>
            <BrowserSiteMark place={place} />
            <span className="alo-browser-row-text">
              <strong>{place.title}</strong>
              <small>{place.kind === "url" ? browserAddressLabel(place.value) : "Websuche"}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
