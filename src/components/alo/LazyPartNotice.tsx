import { useState } from "react";
import "./alo-lazy-part.css";

type PartNoticeProps = {
  failed: boolean;
  retry: () => void;
  /** Trying again has already failed once. */
  retried: boolean;
  /** A dialog has no place of its own in the page, so its notice floats. */
  floating: boolean;
};

/** What stands in a part's place while it loads or when that failed. */
export function LazyPartNotice({ failed, retry, retried, floating }: PartNoticeProps) {
  const [hidden, setHidden] = useState(false);
  const place = floating ? "floating" : "inline";
  if (hidden) return null;
  if (failed)
    return (
      <div role="alert" className="alo-lazy-part" data-place={place}>
        <p>
          {retried
            ? "Das hat noch nicht geklappt. Lade die Seite neu, sobald du wieder online bist."
            : "Dieser Bereich konnte nicht geladen werden. Prüfe deine Verbindung."}
        </p>
        <div>
          {/* Some browsers remember a failed file until the page is loaded again. */}
          {retried ? (
            <button type="button" autoFocus onClick={() => window.location.reload()}>
              Seite neu laden
            </button>
          ) : (
            <button type="button" onClick={retry}>
              Erneut versuchen
            </button>
          )}
          {floating && (
            <button type="button" onClick={() => setHidden(true)}>
              Ausblenden
            </button>
          )}
        </div>
      </div>
    );
  return (
    <div
      role="status"
      aria-label="Bereich wird geladen"
      className="alo-lazy-part"
      data-place={place}
    >
      <span aria-hidden="true" />
    </div>
  );
}
