import type { ReactNode } from "react";
import { Bookmark, Check, CircleAlert, Copy, Info, Volume2, VolumeX } from "lucide-react";
import { ContentActionButton, CONTENT_ICON_ACTION_CLASS } from "../alo/ContentActionButton";
import { providerLabel } from "../../lib/ai-providers";
import type { MiraCopyResult } from "../../apps/mira/mira-copy";

export type MiraAnswerMeta = {
  provider?: string;
  task?: string;
  model?: string;
  routingReason?: string;
};

export function MiraAnswerActions({
  meta,
  speaking,
  onSpeak,
  onCopy,
  copyStatus,
  onBookmark,
  children,
}: {
  meta?: MiraAnswerMeta;
  speaking: boolean;
  onSpeak: () => void;
  onCopy: () => void;
  copyStatus?: MiraCopyResult;
  onBookmark: () => void;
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

  return (
    <div
      className="mira-answer-actions mt-2 flex flex-wrap items-center gap-1"
      role="group"
      aria-label="Aktionen für Miras Antwort"
    >
      {children}
      {meta && (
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
            {meta.routingReason && <p>Auswahlregel: {meta.routingReason}</p>}
            {meta.provider === "lovable" && (
              <p>Lovable Gateway; das interne Backend ist nicht ausgewiesen.</p>
            )}
            <p>
              {meta.task} · {meta.provider} · Modellkennung: {meta.model}
            </p>
          </div>
        </details>
      )}
      <ContentActionButton
        iconOnly
        icon={speaking ? VolumeX : Volume2}
        label={speaking ? "Miras Antwort stoppen" : "Miras Antwort vorlesen"}
        pressed={speaking}
        onClick={onSpeak}
      />
      <ContentActionButton
        iconOnly
        icon={copyStatus === "copied" ? Check : copyStatus === "failed" ? CircleAlert : Copy}
        iconClassName={copyStatus === "failed" ? "text-destructive" : undefined}
        label={copyLabel}
        onClick={onCopy}
      />
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {copyAnnouncement}
      </span>
      <ContentActionButton iconOnly icon={Bookmark} label="Merken" onClick={onBookmark} />
    </div>
  );
}
