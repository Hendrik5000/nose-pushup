import { useState } from "react";
import {
  findLatestMiraComparison,
  localConversationOverview,
  MIRA_REVIEW_PROMPTS,
  type MiraReviewKind,
  type ReviewMessage,
} from "@/lib/mira-conversation-review";

export function MiraConversationReview({
  messages,
  disabled,
  providerAvailable,
  onRequest,
}: {
  messages: ReviewMessage[];
  disabled: boolean;
  providerAvailable: boolean;
  onRequest: (prompt: string) => void;
}) {
  const [kind, setKind] = useState<MiraReviewKind>("summary");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const comparison = findLatestMiraComparison(messages);
  const answered = messages.at(-1)?.role === "assistant" && !!messages.at(-1)?.content.trim();
  if (!messages.length) return null;
  const overview = overviewOpen ? localConversationOverview(messages) : null;
  return (
    <details className="mt-2 rounded-2xl border border-border bg-card/60 px-3 py-1">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
        Gespräch auswerten &amp; Antwort vergleichen
      </summary>
      <div className="space-y-3 pb-3">
        <button
          type="button"
          className="min-h-11 rounded-xl border border-border px-3 text-xs"
          onClick={() => setOverviewOpen((v) => !v)}
        >
          {overviewOpen ? "Lokale Übersicht ausblenden" : "Lokale Übersicht anzeigen"}
        </button>
        {overview && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {overview.messageCount} Textnachrichten · {overview.userCount} Fragen/Beiträge ·{" "}
              {overview.assistantCount} Mira-Antworten. Die lokale Übersicht zeigt tatsächliche
              Auszüge, keine KI-Zusammenfassung.
              {overview.omitted > 0
                ? ` ${overview.omitted} ältere Nachrichten sind hier nicht aufgeführt.`
                : ""}
            </p>
            <ul className="divide-y divide-border">
              {overview.recent.map((m, i) => (
                <li className="py-2 text-xs break-words" key={i}>
                  <strong>{m.role === "user" ? "Du" : "Mira"}</strong> · {m.excerpt}
                </li>
              ))}
            </ul>
          </div>
        )}
        <label className="block text-xs">
          KI-Auswertung
          <select
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
            value={kind}
            onChange={(e) => setKind(e.target.value as MiraReviewKind)}
          >
            <option value="summary">Gespräch zusammenfassen</option>
            <option value="short" disabled={!answered}>
              Kürzere Antwortvariante
            </option>
            <option value="detail" disabled={!answered}>
              Ausführlichere Variante
            </option>
            <option value="alternative" disabled={!answered}>
              Andere Perspektive
            </option>
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          Nur nach deinem Klick wird der verfügbare Gesprächsverlauf an den regulären KI-Anbieter
          gesendet. Lange Verläufe können gekürzt sein. Keine Websuche oder zusätzlichen App-Daten;
          Anbieterlimits und mögliche Kosten gelten wie bisher. Die ursprüngliche Antwort bleibt
          erhalten.
        </p>
        <button
          type="button"
          className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
          disabled={disabled || !providerAvailable || (kind !== "summary" && !answered)}
          onClick={() => onRequest(MIRA_REVIEW_PROMPTS[kind])}
        >
          {kind === "summary" ? "Zusammenfassung anfordern" : "Variante anfordern"}
        </button>
        {!providerAvailable && (
          <p className="text-xs text-muted-foreground">
            Kein KI-Anbieter verfügbar. Die lokale Übersicht bleibt nutzbar.
          </p>
        )}
        {comparison && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Antwortvergleich</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["Original", comparison.original],
                  ["Variante", comparison.variant],
                ] as const
              ).map(([label, body]) => (
                <section key={label} className="min-w-0 rounded-xl border border-border p-3">
                  <h5 className="text-xs font-semibold">{label}</h5>
                  <p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                    {body}
                  </p>
                </section>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
