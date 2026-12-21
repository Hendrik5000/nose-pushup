import { useState } from "react";
import {
  saveMiraActionEntry,
  validateMiraActionCard,
} from "@/lib/mira-action-cards";
import {
  formatMiraActionAmount,
  formatMiraActionDate,
} from "@/lib/mira-action-display";
import { recordMiraActivity } from "@/lib/mira-activity-log";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import { getTutorial } from "@/lib/tutorials";

type MiraActionCardProps = { action: unknown; userId: string };

const KIND_LABELS: Record<string, string> = {
  task: "Aufgabe",
  note: "Notiz",
  document: "Beleg",
};

/** Renders the fixed confirmation card; saving happens only on an explicit click. */
export function MiraActionCard({ action, userId }: MiraActionCardProps) {
  const parsed = validateMiraActionCard(action);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");
  if (parsed && parsed.type === "startTour") {
    return <MiraTourCard tutorialId={parsed.tutorialId} userId={userId} />;
  }
  if (!parsed) return null;

  const kindLabel = KIND_LABELS[parsed.kind] ?? "Eintrag";
  const activityLabel =
    (KIND_LABELS[parsed.kind] ?? "Eintrag") + ": " + parsed.title;
  const save = () => {
    if (status === "saved") return;
    try {
      saveMiraActionEntry(parsed, userId);
      recordMiraActivity({ userId, kind: "entry", label: activityLabel });
      setStatus("saved");
      setMessage("Im Alo-Workspace gespeichert.");
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error ? error.message : "Speichern fehlgeschlagen.",
      );
    }
  };

  return (
    <section
      className="mt-3 min-w-0 overflow-hidden rounded-2xl border border-primary/25 bg-card/80 p-3 text-foreground sm:p-4"
      aria-label={"Mira-Vorschlag: " + kindLabel + " erstellen"}
    >
      <h3 className="text-sm font-semibold">
        {kindLabel + ": " + parsed.title}
      </h3>
      {parsed.kind === "document" && parsed.documentDate && (
        <p className="mt-1 text-xs text-muted-foreground">
          Datum: {formatMiraActionDate(parsed.documentDate)}
        </p>
      )}
      {parsed.kind === "document" &&
        parsed.amount !== undefined &&
        parsed.currency && (
          <p className="mt-1 text-xs text-muted-foreground">
            Betrag: {formatMiraActionAmount(parsed.amount, parsed.currency)}
          </p>
        )}
      {parsed.kind === "document" && (
        <p className="mt-1 break-words text-xs text-muted-foreground">
          Dokument: {parsed.documentName}
        </p>
      )}
      {parsed.kind !== "document" && parsed.due && (
        <p className="mt-1 text-[10px] text-muted-foreground">
          Fällig: {formatMiraActionDate(parsed.due)}
        </p>
      )}
      <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
        {parsed.text}
      </p>
      {status !== "saved" && (
        <button
          type="button"
          onClick={save}
          className="mt-3 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          {parsed.kind === "document"
            ? "Beleg als Notiz speichern"
            : "In Alo speichern"}
        </button>
      )}
      {message && (
        <p className="mt-2 text-[10px] text-muted-foreground" role="status">
          {message}
        </p>
      )}
      <p className="mt-2 text-[10px] text-muted-foreground">
        Nur nach deinem Klick &ndash; nichts wird automatisch gespeichert.
      </p>
    </section>
  );
}

/** Tour-Karte: startet eine echte Alo-Tour nur nach ausdruecklichem Klick. */
function MiraTourCard({
  tutorialId,
  userId,
}: {
  tutorialId: string;
  userId: string;
}) {
  const tutorial = getTutorial(tutorialId);
  const [started, setStarted] = useState(false);
  if (!tutorial) return null;
  const start = () => {
    if (started) return;
    try {
      window.dispatchEvent(
        new CustomEvent(MIRA_TUTORIAL_EVENT, {
          detail: { tutorialId: tutorial.id },
        }),
      );
      recordMiraActivity({
        userId,
        kind: "tour",
        label: "Tour: " + tutorial.title,
      });
      setStarted(true);
    } catch {
      /* Overlay nicht erreichbar; Touren koennen auch im Profil gestartet werden. */
    }
  };
  return (
    <section
      className="mt-3 min-w-0 overflow-hidden rounded-2xl border border-primary/25 bg-card/80 p-3 text-foreground sm:p-4"
      aria-label={"Mira-Vorschlag: Tour " + tutorial.title}
    >
      <h3 className="text-sm font-semibold">{"Tour: " + tutorial.title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {tutorial.description}
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        {tutorial.steps.slice(0, 3).map((step) => (
          <li key={step.id}>{step.title}</li>
        ))}
      </ol>
      {!started && (
        <button
          type="button"
          onClick={start}
          className="mt-3 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          Tour starten
        </button>
      )}
      {started && (
        <p className="mt-2 text-[10px] text-muted-foreground" role="status">
          Tour gestartet.
        </p>
      )}
      <p className="mt-2 text-[10px] text-muted-foreground">
        Nur nach deinem Klick &ndash; nichts startet automatisch.
      </p>
    </section>
  );
}
