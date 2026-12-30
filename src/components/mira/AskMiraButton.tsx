import { MiraMark } from "./MiraMark";

export const ASK_MIRA = "alo-ask-mira";

/** Mira above the page one is on, with questions that fit it. The shell opens her. */
export function AskMiraButton() {
  return (
    <button
      type="button"
      className="alo-page-header-button alo-page-header-mira"
      aria-label="Mira zu dieser Seite fragen"
      title="Mira zu dieser Seite fragen"
      aria-haspopup="dialog"
      onClick={(event) =>
        window.dispatchEvent(new CustomEvent(ASK_MIRA, { detail: event.currentTarget }))
      }
    >
      <MiraMark />
    </button>
  );
}
