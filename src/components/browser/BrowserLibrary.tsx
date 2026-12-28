import { useEffect, useRef, useState, type ReactNode } from "react";
import { History, Plus, X } from "lucide-react";
import { AloEmptyState } from "@/components/alo/AloEmptyState";
import { Switch } from "@/components/ui/switch";
import { useGlide } from "@/hooks/useGlide";
import { hasLegacyBrowserExtras } from "@/lib/local-store";
import {
  browserVisitDays,
  clearBrowserVisits,
  removeBookmark,
  removeBrowserVisit,
  removeReadingItem,
  setBrowserStartUrl,
  setBrowserVisitsOff,
  type BrowserExtrasStore,
  type BrowserPlace,
} from "@/lib/browser-extras";
import { browserAddressLabel } from "@/lib/browser-omnibox";
import { BrowserSiteMark } from "./BrowserSiteMark";

export type LibrarySection = "bookmarks" | "reading" | "visits" | "options";
const SECTIONS: { id: LibrarySection; label: string }[] = [
  { id: "bookmarks", label: "Favoriten" },
  { id: "reading", label: "Leseliste" },
  { id: "visits", label: "Verlauf" },
  { id: "options", label: "Optionen" },
];

/** Favoriten, Leseliste und Verlauf an einem Ort. Alles bleibt auf diesem Gerät. */
export function BrowserLibrary({
  section,
  onSection,
  browserExtras,
  change,
  message,
  onOpen,
  onDone,
}: {
  section: LibrarySection;
  onSection: (section: LibrarySection) => void;
  browserExtras: BrowserExtrasStore;
  /** Speichert eine Änderung; ein Text ist der Grund, warum es nicht ging. */
  change: (edit: (store: BrowserExtrasStore) => BrowserExtrasStore | string) => boolean;
  message: string | null;
  onOpen: (place: BrowserPlace, newTab?: boolean) => void;
  onDone: () => void;
}) {
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [startUrlDraft, setStartUrlDraft] = useState(browserExtras.startUrl ?? "");
  const [startSaved, setStartSaved] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);

  const needle = query.trim().toLowerCase();
  const fits = (place: BrowserPlace) =>
    !needle || `${place.title} ${place.value}`.toLowerCase().includes(needle);
  const saved = (items: BrowserExtrasStore["bookmarks"]) =>
    [...items]
      .reverse()
      .map((item) => ({ id: item.id, kind: "url" as const, value: item.url, title: item.title }))
      .filter(fits);
  const bookmarks = saved(browserExtras.bookmarks);
  const reading = saved(browserExtras.readingList);
  const visits = (browserExtras.visits ?? []).filter(fits);
  useGlide(
    list,
    `${section} ${[...bookmarks, ...reading].map((item) => item.id).join(" ")} ${visits.length}`,
  );
  const searchable =
    section === "bookmarks"
      ? browserExtras.bookmarks.length
      : section === "reading"
        ? browserExtras.readingList.length
        : section === "visits"
          ? (browserExtras.visits?.length ?? 0)
          : 0;

  const saveStartUrl = () => {
    setStartSaved(null);
    if (!change((store) => setBrowserStartUrl(store, startUrlDraft))) return;
    setStartSaved(
      startUrlDraft.trim()
        ? "Startseite gespeichert."
        : "Startseite gelöscht. Neue Tabs zeigen wieder Alos Startseite.",
    );
  };

  const row = (
    place: BrowserPlace,
    key: string,
    remove: () => void,
    detail?: string,
  ): ReactNode => (
    <li key={key} data-glide={key} className="alo-browser-library-row">
      <button type="button" className="alo-browser-row" onClick={() => onOpen(place)}>
        <BrowserSiteMark place={place} />
        <span className="alo-browser-row-text">
          <strong>{place.title}</strong>
          <small>
            {detail && `${detail} · `}
            {place.kind === "url" ? browserAddressLabel(place.value) : "Websuche"}
          </small>
        </span>
      </button>
      <button
        type="button"
        className="alo-browser-icon"
        onClick={() => onOpen(place, true)}
        aria-label={`${place.title} in neuem Tab öffnen`}
        title="In neuem Tab öffnen"
      >
        <Plus aria-hidden="true" />
      </button>
      <button
        type="button"
        className="alo-browser-icon"
        onClick={remove}
        aria-label={`${place.title} entfernen`}
        title="Entfernen"
      >
        <X aria-hidden="true" />
      </button>
    </li>
  );
  const nothingFound = (
    <AloEmptyState illustration="search" title={`Nichts zu „${query.trim()}“.`} />
  );

  return (
    <section className="alo-browser-panel" aria-labelledby="alo-browser-library-title">
      <header className="alo-browser-panel-head">
        <h2 id="alo-browser-library-title" ref={title} tabIndex={-1}>
          Bibliothek
        </h2>
        <button type="button" className="alo-browser-text-button" onClick={onDone}>
          Fertig
        </button>
      </header>
      <div className="alo-browser-segments" role="group" aria-label="Bereich der Bibliothek">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === section}
            onClick={() => {
              onSection(item.id);
              setQuery("");
              setConfirmClear(false);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {message && (
        <p role="alert" className="alo-browser-note">
          {message}
        </p>
      )}
      {searchable > 5 && (
        <input
          type="search"
          className="alo-browser-library-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={`${SECTIONS.find((item) => item.id === section)?.label} durchsuchen`}
          placeholder="Durchsuchen"
          enterKeyHint="search"
        />
      )}
      <div className="alo-browser-library-list" ref={list} key={section}>
        {section === "bookmarks" &&
          (browserExtras.bookmarks.length === 0 ? (
            <AloEmptyState
              illustration="bookmarks"
              title="Noch keine Favoriten."
              hint="Tippe auf einer Seite auf den Stern in der Adressleiste."
            />
          ) : bookmarks.length ? (
            <ul className="alo-browser-rows">
              {bookmarks.map((item) =>
                row(item, item.id, () => change((store) => removeBookmark(store, item.id))),
              )}
            </ul>
          ) : (
            nothingFound
          ))}
        {section === "reading" &&
          (browserExtras.readingList.length === 0 ? (
            <AloEmptyState
              illustration="reading-list"
              title="Die Leseliste ist leer."
              hint="Seiten, die du zum späteren Lesen ablegst, erscheinen hier."
            />
          ) : reading.length ? (
            <ul className="alo-browser-rows">
              {reading.map((item) =>
                row(item, item.id, () => change((store) => removeReadingItem(store, item.id))),
              )}
            </ul>
          ) : (
            nothingFound
          ))}
        {section === "visits" &&
          (browserExtras.visitsOff ? (
            <AloEmptyState
              icon={History}
              title="Der Verlauf ist ausgeschaltet."
              hint="Unter Optionen kannst du ihn wieder einschalten."
            />
          ) : !browserExtras.visits?.length ? (
            <AloEmptyState
              icon={History}
              title="Noch kein Verlauf."
              hint="Besuchte Seiten und Suchen erscheinen hier. Private Links nicht."
            />
          ) : visits.length ? (
            <>
              {browserVisitDays(visits).map((day) => (
                <div key={day.label}>
                  <h3>{day.label}</h3>
                  <ul className="alo-browser-rows">
                    {day.visits.map((visit) =>
                      row(
                        visit,
                        `${visit.kind} ${visit.value}`,
                        () => change((store) => removeBrowserVisit(store, visit)),
                        new Date(visit.at).toLocaleTimeString("de-DE", {
                          hour: "2-digit",
                          minute: "2-digit",
                        }),
                      ),
                    )}
                  </ul>
                </div>
              ))}
              <div className="alo-browser-clear">
                {confirmClear ? (
                  <>
                    <p>Den ganzen Verlauf auf diesem Gerät löschen?</p>
                    <button
                      type="button"
                      className="alo-browser-danger"
                      onClick={() => {
                        change(clearBrowserVisits);
                        setConfirmClear(false);
                      }}
                    >
                      Löschen
                    </button>
                    <button
                      type="button"
                      className="alo-browser-text-button"
                      onClick={() => setConfirmClear(false)}
                    >
                      Abbrechen
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="alo-browser-text-button"
                    onClick={() => setConfirmClear(true)}
                  >
                    Verlauf löschen
                  </button>
                )}
              </div>
            </>
          ) : (
            nothingFound
          ))}
        {section === "options" && (
          <div className="alo-browser-options">
            <label className="alo-browser-option" htmlFor="alo-browser-keep-visits">
              <span>
                <strong>Verlauf merken</strong>
                <small>Ausschalten löscht auch den bisherigen Verlauf.</small>
              </span>
              <Switch
                id="alo-browser-keep-visits"
                checked={!browserExtras.visitsOff}
                onCheckedChange={(on) => change((store) => setBrowserVisitsOff(store, !on))}
              />
            </label>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                saveStartUrl();
              }}
            >
              <label htmlFor="alo-browser-start-url">Startseite</label>
              <div className="alo-browser-field">
                <input
                  id="alo-browser-start-url"
                  type="text"
                  inputMode="url"
                  value={startUrlDraft}
                  onChange={(event) => setStartUrlDraft(event.target.value)}
                  placeholder="https://…"
                  aria-describedby="alo-browser-start-hint"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={500}
                />
                <button type="submit" className="alo-browser-text-button">
                  Speichern
                </button>
              </div>
              <p id="alo-browser-start-hint">
                {browserExtras.startUrl
                  ? `Aktuell: ${browserExtras.startUrl}`
                  : "Leer lassen, dann zeigt Alo die eigene Startseite."}
              </p>
              {startSaved && <p role="status">{startSaved}</p>}
            </form>
            <p>
              Favoriten, Leseliste, Verlauf und offene Tabs bleiben auf diesem Gerät und gehören zu
              deinem Konto.
              {hasLegacyBrowserExtras() &&
                " Ältere Lesezeichen ohne Konto bleiben unverändert und werden nicht übernommen."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
