import { useState } from "react";
import "./alo-lazy-part.css";

type PartNoticeProps = {
  failed: boolean;
  retry: () => void;
  /** A dialog has no place of its own in the page, so its notice floats. */
  floating: boolean;
};

/** What stands in a part's place while it loads or when that failed. */
export function LazyPartNotice({ failed, retry, floating }: PartNoticeProps) {
  const [hidden, setHidden] = useState(false);
  const place = floating ? "floating" : "inline";
  if (hidden) return null;
  if (failed)
    return (
      <div role="alert" className="alo-lazy-part" data-place={place}>
        <p>Dieser Bereich konnte nicht geladen werden. Prüfe deine Verbindung.</p>
        <div>
          <button type="button" onClick={retry}>
            Erneut versuchen
          </button>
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
