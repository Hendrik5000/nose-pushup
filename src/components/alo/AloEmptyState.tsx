/**
 * Alo 1.241: Ehrlicher, wiederverwendbarer Leerzustand im Alo-Stil.
 * Keine erfundenen Inhalte – Illustration, Titel, Hinweis und optional eine Aktion.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./alo-empty-state.css";

type IllustrationKind = "bookmarks" | "reading-list" | "search";

export type AloEmptyStateProps = {
  icon?: LucideIcon;
  illustration?: IllustrationKind;
  title: string;
  hint?: string;
  action?: ReactNode;
};

function EmptyIllustration({ kind }: { kind: IllustrationKind }) {
  return (
    <svg
      className="alo-illustrated-empty-illustration"
      data-empty-illustration={kind}
      viewBox="0 0 96 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="48" cy="32" r="29" fill="currentColor" opacity=".045" />
      {kind === "bookmarks" ? (
        <>
          <rect x="28" y="13" width="47" height="39" rx="6" fill="currentColor" opacity=".07" />
          <rect x="21" y="8" width="44" height="44" rx="6" stroke="currentColor" opacity=".6" />
          <path
            d="M21 19h44M28 14h2m4 0h2m4 0h2"
            stroke="currentColor"
            opacity=".5"
            strokeLinecap="round"
          />
          <path d="M37 24h13v23l-6.5-5-6.5 5V24Z" fill="currentColor" opacity=".18" />
          <path
            d="M37 24h13v23l-6.5-5-6.5 5V24Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
          <path d="M71 27v10m-5-5h10" stroke="currentColor" opacity=".6" strokeLinecap="round" />
        </>
      ) : kind === "reading-list" ? (
        <>
          <path
            d="M19 18c12-4 22-2 29 5 7-7 17-9 29-5v32c-12-3-22-1-29 5-7-6-17-8-29-5V18Z"
            fill="currentColor"
            opacity=".07"
          />
          <path
            d="M19 18c12-4 22-2 29 5 7-7 17-9 29-5v32c-12-3-22-1-29 5-7-6-17-8-29-5V18Zm29 5v32"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            opacity=".85"
          />
          <path
            d="M26 27c5-1 10 0 15 3m-15 5c5-1 10 0 15 3m14-8c5-3 10-4 15-3m-15 11c5-3 10-4 15-3"
            stroke="currentColor"
            strokeLinecap="round"
            opacity=".45"
          />
          <path
            d="M60 17V9l4 3 4-3v7"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <rect x="17" y="12" width="56" height="42" rx="8" fill="currentColor" opacity=".06" />
          <path
            d="M25 21h29M25 29h14M25 37h10"
            stroke="currentColor"
            opacity=".35"
            strokeLinecap="round"
          />
          <circle cx="55" cy="31" r="13" fill="currentColor" opacity=".08" />
          <circle cx="55" cy="31" r="13" stroke="currentColor" strokeWidth="1.6" />
          <path d="m65 41 13 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M50 31h10" stroke="currentColor" opacity=".7" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function AloEmptyState({
  icon: Icon,
  illustration,
  title,
  hint,
  action,
}: AloEmptyStateProps) {
  return (
    <div data-alo-empty-state="true" className="alo-illustrated-empty">
      {illustration ? (
        <EmptyIllustration kind={illustration} />
      ) : Icon ? (
        <Icon aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
      ) : null}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {hint && <p className="alo-illustrated-empty-hint text-xs text-muted-foreground">{hint}</p>}
      {action && <div className="alo-illustrated-empty-action">{action}</div>}
    </div>
  );
}
