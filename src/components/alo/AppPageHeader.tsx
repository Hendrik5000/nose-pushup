import type { ReactNode, Ref } from "react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { AskMiraButton } from "@/components/mira/AskMiraButton";
import { cn } from "@/lib/utils";
import "./alo-page-header.css";

/**
 * Eine Kopfzeile für alle Alo-Seiten: links der Weg zurück, in der Mitte der Name,
 * rechts Mira und höchstens eine Aktion. Ohne `back` führt der Knopf zur Startseite.
 */
export function AppPageHeader({
  title,
  titleId,
  titleRef,
  subtitle,
  back,
  actions,
  className,
}: {
  title: ReactNode;
  titleId?: string;
  /** Für Seiten, die nach dem Öffnen die Überschrift ansprechen. */
  titleRef?: Ref<HTMLHeadingElement>;
  subtitle?: ReactNode;
  back?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("alo-page-header", className)}>
      <div className="alo-page-header-side">{back ?? <AloHomeLink iconOnly />}</div>
      <div className="alo-page-header-title">
        <h1 id={titleId} ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
          {title}
        </h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="alo-page-header-side" data-end="">
        <AskMiraButton />
        {actions}
      </div>
    </header>
  );
}
