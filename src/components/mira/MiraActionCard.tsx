import { useRef, useState } from "react";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { saveCalendarEntry } from "@/lib/alo-calendar";
import {
  saveMiraActionEntry,
  validateMiraActionCard,
  type MiraCalendarActionCard,
} from "@/lib/mira-action-cards";
import {
  formatMiraActionAmount,
  formatMiraActionDate,
  miraEntryDestination,
  miraTourStepCountLabel,
} from "@/lib/mira-action-display";
import { confirmMiraAction, miraActionCardKey } from "@/lib/mira-action-confirmation";
import { recordMiraActivity } from "@/lib/mira-activity-log";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import { getTutorial } from "@/lib/tutorials";
import { MiraDayReportCard } from "./MiraDayReportCard";
import { MiraReminderCard } from "./MiraReminderCard";

type MiraActionCardProps = { action: unknown; userId: string };

const KIND_LABELS: Record<string, string> = {
  task: "Aufgabe",
  note: "Notiz",
  document: "Beleg",
};

/** Renders the fixed confirmation card; saving happens only on an explicit click. */
export function MiraActionCard({ action, userId }: MiraActionCardProps) {
  const parsed = validateMiraActionCard(action);
  if (!parsed) return null;
  const key = miraActionCardKey(userId, parsed);
  if (parsed.type === "saveReminder")
    return <MiraReminderCard key={key} action={parsed} userId={userId} />;
  if (parsed.type === "showDayReport")
    return <MiraDayReportCard key={key} action={parsed} userId={userId} />;
  if (parsed.type === "createCalendarEntry")
    return <MiraCalendarCard key={key} parsed={parsed} userId={userId} />;
  if (parsed.type === "startTour") {
    return <MiraTourCard key={key} tutorialId={parsed.tutorialId} userId={userId} />;
  }
  return <MiraEntryCard key={key} parsed={parsed} userId={userId} />;
}

type MiraEntry = Exclude<
  NonNullable<ReturnType<typeof validateMiraActionCard>>,
  { type: "startTour" | "createCalendarEntry" | "showDayReport" | "saveReminder" }
>;

function MiraCalendarCard({ parsed, userId }: { parsed: MiraCalendarActionCard; userId: string }) {
  const epoch = useRef(getAloOwnerEpoch());
  const gate = useRef<"ready" | "saving" | "saved">("ready");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  return (
    <section
      className="mt-3 min-w-0 space-y-2 rounded-2xl border border-border bg-card/80 p-3"
      aria-label="Mira-Vorschlag: Termin erstellen"
    >
      <h3 className="break-words text-sm font-semibold">Termin: {parsed.title}</h3>
      <p className="text-sm">
        {formatMiraActionDate(parsed.date)} · {parsed.time} Uhr
      </p>
      <p className="text-xs text-muted-foreground">
        Persönlicher Kalender auf diesem Gerät. Nur nach deiner Bestätigung.
      </p>
      {status !== "saved" && (
        <button
          type="button"
          className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
          onClick={() => {
            const result = confirmMiraAction(
              gate,
              () => saveCalendarEntry(userId, epoch.current, parsed),
              () => recordMiraActivity({ userId, kind: "entry", label: "Termin erstellt" }),
            );
            if (result !== "ignored") setStatus(result);
          }}
        >
          Termin speichern
        </button>
      )}
      {status === "saved" && (
        <p role="status" className="text-xs">
          Termin gespeichert.
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="text-xs text-destructive">
          Nicht gespeichert. Anmeldung und Gerätespeicher prüfen.
        </p>
      )}
    </section>
  );
}

function MiraEntryCard({ parsed, userId }: { parsed: MiraEntry; userId: string }) {
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");
  const ownerEpoch = useRef(getAloOwnerEpoch());
  const writeGate = useRef<"ready" | "saving" | "saved">("ready");

  const kindLabel = KIND_LABELS[parsed.kind] ?? "Eintrag";
  const destination = miraEntryDestination(parsed.kind);
  const activityLabel = kindLabel + ": " + parsed.title;
  const save = () => {
    const result = confirmMiraAction(
      writeGate,
      () => saveMiraActionEntry(parsed, userId, ownerEpoch.current),
      () => recordMiraActivity({ userId, kind: "entry", label: activityLabel }),
    );
    if (result === "ignored") return;
    if (result === "error") {
      setStatus("error");
      setMessage("Speichern fehlgeschlagen. Versuch es erneut.");
      return;
    }
    setStatus("saved");
    setMessage("Gespeichert in: " + destination + ".");
  };

  return (
    <section
      className="mt-3 min-w-0 overflow-hidden rounded-2xl border border-primary/25 bg-card/80 p-3 text-foreground sm:p-4"
      aria-label={"Mira-Vorschlag: " + kindLabel + " erstellen"}
    >
      <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
        {kindLabel + ": " + parsed.title}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">Speicherort: {destination}</p>
      {parsed.kind === "document" && parsed.documentDate && (
        <p className="mt-1 text-xs text-muted-foreground">
          Datum: {formatMiraActionDate(parsed.documentDate)}
        </p>
      )}
      {parsed.kind === "document" && parsed.amount !== undefined && parsed.currency && (
        <p className="mt-1 text-xs text-muted-foreground">
          Betrag: {formatMiraActionAmount(parsed.amount, parsed.currency)}
        </p>
      )}
      {parsed.kind === "document" && (
        <p className="mt-1 [overflow-wrap:anywhere] text-xs text-muted-foreground">
          Dokument: {parsed.documentName}
        </p>
      )}
      {parsed.kind !== "document" && parsed.due && (
        <p className="mt-1 text-[10px] text-muted-foreground">
          Fällig: {formatMiraActionDate(parsed.due)}
        </p>
      )}
      <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs text-muted-foreground">
        {parsed.text}
      </p>
      {status !== "saved" && (
        <button
          type="button"
          onClick={save}
          className="mt-3 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          {parsed.kind === "document" ? "Beleg als Notiz speichern" : kindLabel + " speichern"}
        </button>
      )}
      {message && (
        <p
          className="mt-2 text-[10px] text-muted-foreground"
          role={status === "error" ? "alert" : "status"}
        >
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
function MiraTourCard({ tutorialId, userId }: { tutorialId: string; userId: string }) {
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
      <p className="mt-1 text-xs text-muted-foreground">{tutorial.description}</p>
      <p className="mt-2 text-xs font-medium">{miraTourStepCountLabel(tutorial.steps.length)}</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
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
