import type { ReactNode } from "react";
import {
  Bookmark,
  Check,
  CircleAlert,
  Copy,
  Ellipsis,
  Info,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ContentActionButton, CONTENT_ICON_ACTION_CLASS } from "../alo/ContentActionButton";
import { providerLabel } from "../../lib/ai-providers";
import type { MiraCopyResult } from "../../apps/mira/mira-copy";

export type MiraAnswerMeta = {
  provider?: string;
  task?: string;
  model?: string;
  routingReason?: string;
  /** What was sent along; missing for answers from before this was recorded. */
  sources?: string[];
};
export type MiraAnswerRating = "up" | "down";

export function MiraAnswerActions({
  meta,
  speaking,
  onSpeak,
  onCopy,
  copyStatus,
  onBookmark,
  rating,
  onRate,
  children,
}: {
  meta?: MiraAnswerMeta;
  speaking: boolean;
  onSpeak: () => void;
  onCopy: () => void;
  copyStatus?: MiraCopyResult;
  onBookmark: () => void;
  rating?: MiraAnswerRating;
  onRate?: (rating: MiraAnswerRating) => void;
  children?: ReactNode;
}) {
  const copyLabel =
    copyStatus === "copied"
      ? "Kopiert"
      : copyStatus === "failed"
        ? "Kopieren fehlgeschlagen"
        : "Kopieren";
  const copyAnnouncement =
    copyStatus === "copied"
      ? "In die Zwischenablage kopiert."
      : copyStatus === "failed"
        ? "Kopieren fehlgeschlagen. Prüfe den Zwischenablagezugriff und versuche es erneut."
        : "";
  const diagnostics = meta && (
    <details className="mira-answer-details rounded-lg text-xs text-muted-foreground open:basis-full">
      <summary
        className={`${CONTENT_ICON_ACTION_CLASS} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
        aria-label="Technische Details"
        title="Technische Details"
      >
        <Info className="h-4 w-4" aria-hidden="true" />
      </summary>
      <div className="mira-answer-diagnostics space-y-1 break-words rounded-lg bg-secondary/40 p-3">
        <p>Anbieter für diese Antwort: {providerLabel(meta.provider ?? "unbekannt")}</p>
        {Array.isArray(meta.sources) && meta.sources.length > 0 && (
          <p>Verwendete Quellen: {meta.sources.join(", ")}</p>
        )}
        {meta.routingReason && (
          <>
            <p>Auswahlregel: {meta.routingReason}</p>
            <p>
              Die Auswahlregel beschreibt die Wahl vor der Anfrage, keinen nachträglichen
              Modellwechsel.
            </p>
          </>
        )}
        {meta.provider === "lovable" && (
          <p>Lovable Gateway; das interne Backend ist nicht ausgewiesen.</p>
        )}
        {meta.provider === "openrouter" && meta.model === "openrouter/free" && (
          <p>Free-Router angefragt. Das konkrete Antwortmodell wurde nicht bestätigt.</p>
        )}
        {meta.provider === "google" && (
          <p>
            Modellkennung der Anfrage; die genaue Modellversion beim Anbieter wurde nicht geprüft.
          </p>
        )}
        <p>
          {meta.task} · {meta.provider} · Modellkennung: {meta.model}
        </p>
      </div>
    </details>
  );

  return (
    <div
      className="mira-answer-actions mt-2 flex w-full min-w-0 flex-wrap items-center gap-1 [&_button]:text-muted-foreground [&_button:hover]:text-foreground [&_button[aria-pressed=true]]:text-foreground [&_summary]:text-muted-foreground"
      role="group"
      aria-label="Aktionen für Miras Antwort"
    >
      {!onRate && children}
      {!onRate && diagnostics}
      <ContentActionButton
        iconOnly
        icon={copyStatus === "copied" ? Check : copyStatus === "failed" ? CircleAlert : Copy}
        iconClassName={copyStatus === "failed" ? "text-destructive" : undefined}
        label={copyLabel}
        onClick={onCopy}
      />
      {onRate && (
        <ContentActionButton
          iconOnly
          icon={ThumbsUp}
          label="Hilfreiche Antwort"
          pressed={rating === "up"}
          iconClassName={rating === "up" ? "fill-current" : undefined}
          onClick={() => onRate("up")}
        />
      )}
      {onRate && (
        <ContentActionButton
          iconOnly
          icon={ThumbsDown}
          label="Nicht hilfreiche Antwort"
          pressed={rating === "down"}
          iconClassName={rating === "down" ? "fill-current" : undefined}
          onClick={() => onRate("down")}
        />
      )}
      <ContentActionButton
        iconOnly
        icon={speaking ? VolumeX : Volume2}
        label={speaking ? "Miras Antwort stoppen" : "Miras Antwort vorlesen"}
        pressed={speaking}
        onClick={onSpeak}
      />
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyAnnouncement}
      </span>
      {onRate ? (
        <details className="rounded-xl open:basis-full">
          <summary
            className={`${CONTENT_ICON_ACTION_CLASS} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            aria-label="Weitere Antwortaktionen"
            title="Weitere Antwortaktionen"
          >
            <Ellipsis className="h-5 w-5" aria-hidden="true" />
          </summary>
          <div className="flex flex-wrap items-start gap-1 rounded-2xl bg-card p-1">
            <ContentActionButton iconOnly icon={Bookmark} label="Merken" onClick={onBookmark} />
            {children}
            {diagnostics}
            <p className="basis-full px-2 py-1 text-[11px] text-muted-foreground">
              Bewertungen bleiben in deinem Alo-Verlauf; sie werden nicht an einen KI-Anbieter
              gesendet.
            </p>
          </div>
        </details>
      ) : (
        <ContentActionButton iconOnly icon={Bookmark} label="Merken" onClick={onBookmark} />
      )}
    </div>
  );
}
