import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { ArrowRight, CornerDownLeft, Search, X } from "lucide-react";
import {
  browserAddressLabel,
  browserSuggestions,
  type BrowserSuggestion,
} from "@/lib/browser-omnibox";
import type { BrowserExtrasStore, BrowserPlace } from "@/lib/browser-extras";
import { looksLikeBrowserAddress } from "@/lib/browser-link-privacy";
import { BrowserSiteMark } from "./BrowserSiteMark";

const SOURCE_LABEL: Record<BrowserSuggestion["source"], string> = {
  tab: "Offener Tab",
  bookmark: "Favorit",
  reading: "Leseliste",
  visit: "Verlauf",
};

/**
 * Das eine Feld für Adresse und Suche. In Ruhe zeigt es kurz, wo man ist; beim Antippen
 * steht die ganze Adresse markiert da. Vorschläge kommen nur aus diesem Gerät.
 */
export function BrowserOmnibox({
  variant,
  address,
  label,
  extras,
  tabs,
  inputRef,
  leading,
  trailing,
  onSubmit,
  onPick,
  onEditing,
}: {
  variant: "bar" | "start";
  /** Volle Adresse oder Suchbegriff des Tabs. */
  address: string;
  /** Kurzform, solange niemand tippt. */
  label: string;
  extras: BrowserExtrasStore;
  tabs: (BrowserPlace & { id: string })[];
  inputRef: RefObject<HTMLInputElement | null>;
  leading?: ReactNode;
  trailing?: ReactNode;
  onSubmit: (text: string) => void;
  onPick: (suggestion: BrowserSuggestion) => void;
  onEditing?: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [marked, setMarked] = useState(-1);
  const [closed, setClosed] = useState(false);
  const listId = useId();
  const editing = draft !== null;
  const typed = editing && draft !== address ? draft.trim() : "";
  // The start page already lists the last visits right below its field.
  const suggestions =
    editing && (typed || variant === "bar") ? browserSuggestions(typed, extras, tabs) : [];
  const open = editing && !closed && suggestions.length > 0;
  const notifyEditing = useRef(onEditing);
  notifyEditing.current = onEditing;

  useEffect(() => notifyEditing.current?.(editing), [editing]);
  useLayoutEffect(() => {
    if (editing) inputRef.current?.select();
    // Only when editing begins: later the caret belongs to the person typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const finish = () => {
    setDraft(null);
    setMarked(-1);
    setClosed(false);
    inputRef.current?.blur();
  };
  const pick = (suggestion: BrowserSuggestion) => {
    finish();
    onPick(suggestion);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (open && typed) setClosed(true);
      else finish();
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestions.length) {
      event.preventDefault();
      setClosed(false);
      const step = event.key === "ArrowDown" ? 1 : -1;
      // -1 is the text itself, so the arrows lead back to it.
      setMarked((current) => {
        const next = current + step;
        return next < -1 ? suggestions.length - 1 : next >= suggestions.length ? -1 : next;
      });
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const chosen = open ? suggestions[marked] : undefined;
        if (chosen) return pick(chosen);
        const text = (draft ?? address).trim();
        if (!text) return inputRef.current?.focus();
        finish();
        onSubmit(text);
      }}
      className={`alo-browser-omni ${variant === "start" ? "alo-browser-home-search" : ""}`}
      data-editing={editing || undefined}
      role="search"
      aria-label={variant === "bar" ? "Adressleiste" : "Websuche auf der Startseite"}
    >
      {(!editing && leading) || <Search aria-hidden="true" className="alo-browser-omni-icon" />}
      <input
        type="text"
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && marked >= 0 ? `${listId}-${marked}` : undefined}
        value={draft ?? label}
        onFocus={() => setDraft((current) => current ?? address)}
        onBlur={() => {
          setDraft(null);
          setMarked(-1);
          setClosed(false);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          setMarked(-1);
          setClosed(false);
        }}
        onKeyDown={onKeyDown}
        aria-label="Suchen oder Adresse eingeben"
        placeholder="Suchen oder Adresse"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
      />
      {editing ? (
        <>
          {draft && (
            <button
              type="button"
              className="alo-browser-icon"
              aria-label="Eingabe leeren"
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                setDraft("");
                setMarked(-1);
                inputRef.current?.focus();
              }}
            >
              <X aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            className="alo-browser-icon alo-browser-go"
            aria-label="Öffnen oder suchen"
            disabled={!draft.trim()}
            onPointerDown={(event) => event.preventDefault()}
          >
            <ArrowRight aria-hidden="true" />
          </button>
        </>
      ) : (
        trailing
      )}
      {open && (
        <div
          className="alo-browser-suggestions"
          // Keeps the cursor in the field, so the list is still there when the tap lands.
          onPointerDown={(event) => event.preventDefault()}
        >
          {typed && (
            <button type="submit" tabIndex={-1} className="alo-browser-suggest-go">
              {looksLikeBrowserAddress(typed) ? (
                <CornerDownLeft aria-hidden="true" />
              ) : (
                <Search aria-hidden="true" />
              )}
              <span>
                {looksLikeBrowserAddress(typed) ? `${typed} öffnen` : `„${typed}“ im Web suchen`}
              </span>
            </button>
          )}
          <ul id={listId} role="listbox" aria-label={typed ? "Vorschläge" : "Zuletzt besucht"}>
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.source} ${suggestion.kind} ${suggestion.value}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === marked}
                className="alo-browser-row"
                onClick={() => pick(suggestion)}
              >
                <BrowserSiteMark place={suggestion} />
                <span className="alo-browser-row-text">
                  <strong>{suggestion.title}</strong>
                  <small>
                    {suggestion.kind === "url" ? browserAddressLabel(suggestion.value) : "Websuche"}
                  </small>
                </span>
                {typed && (
                  <span className="alo-browser-row-source">{SOURCE_LABEL[suggestion.source]}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
