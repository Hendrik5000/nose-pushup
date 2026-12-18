import { SettingsFlow } from "./SettingsFlow";
/**
 * Alo 1.233: Sicherheitszentrum (Phase 4) — bündelt sicherheitsrelevante
 * Einstellungen an einem Ort, ohne etwas doppelt zu bauen.
 *
 * Jeder Eintrag verweist auf eine wirklich existierende Funktion:
 * - Sensible Aktionen werden app-weit über src/lib/alo-permissions.ts (PR #189)
 *   mit Bestätigung abgesichert.
 * - Berechtigungen/Freigaben: Mira-Datenfreigaben und Kategorie „Datenschutz & Freigaben".
 * - KI-Zugriffe und Protokoll: SuperAiPage (/ai) mit Activity-Log (Alo 1.202) und BYOK (1.200).
 * - Konto-Datenexport: src/lib/account-data-export.ts (Alo 1.233, RLS-autoritative
 *   Lese-Queries — kein Schema-/Migrationszugriff).
 * - Gerätelokale Daten & Wiederherstellung: Kategorie „Meine Alo-Daten" (Alo 1.224/1.225).
 *
 * Ehrlich: Geräte-/Sitzungsverwaltung am Konto und Account-Löschung sind
 * Datenbank-/Auth-Phase-Punkte und werden hier bewusst nicht angeboten.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  accountDataFileName,
  collectAccountData,
  type AccountDataExport,
  type AccountExportClient,
} from "@/lib/account-data-export";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      data-preference={title}
      tabIndex={-1}
      className="rounded-2xl border border-border bg-card/50 p-4"
    >
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

export function SecurityCenterPanel({ userId }: { userId: string | null }) {
  const [exportState, setExportState] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "done"; summary: string }
    | { status: "error"; message: string }
  >({ status: "idle" });

  const handleExport = async () => {
    if (!userId || exportState.status === "loading") return;
    setExportState({ status: "loading" });
    try {
      const data = await collectAccountData(supabase as unknown as AccountExportClient, userId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = accountDataFileName();
      link.click();
      URL.revokeObjectURL(url);
      const rows = data.tables.reduce((sum, entry) => sum + entry.count, 0);
      setExportState({
        status: "done",
        summary:
          data.errors.length > 0
            ? `Export erstellt: ${data.tables.length} Bereiche, ${rows} Einträge. ${data.errors.length} Bereich(e) konnten nicht gelesen werden — siehe JSON unter "errors".`
            : `Export erstellt: ${data.tables.length} Bereiche, ${rows} Einträge.`,
      });
    } catch (error) {
      setExportState({
        status: "error",
        message:
          error instanceof Error
            ? `Konto-Daten konnten nicht exportiert werden: ${error.message}`
            : "Konto-Daten konnten nicht exportiert werden.",
      });
    }
  };

  return (
    <SettingsFlow>
      <Section title="Konto & sensible Aktionen">
        <p className="text-sm text-muted-foreground">
          Kritische Aktionen (Löschen, Abmelden, Zurücksetzen, Bezahlen, Freigaben entziehen und
          ähnliches) sind app-weit abgesichert: Sie brauchen eine ausdrückliche Bestätigung und
          Miras Computer-Use darf sie nicht unbeaufsichtigt ausführen.
        </p>
        <p className="text-xs text-muted-foreground">
          Abmelden findest du unten auf deiner Profil-Seite.
        </p>
      </Section>

      <Section title="Berechtigungen & Freigaben">
        <p className="text-sm text-muted-foreground">
          Zentrale Übersicht der App-Berechtigungen und Datenfreigaben, widerrufbar:
        </p>
        <div className="flex flex-col gap-2">
          <Link
            to="/settings/apps/$appId"
            params={{ appId: "mira" }}
            search={{ from: "/ai" }}
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)]"
          >
            Mira-Datenfreigaben öffnen
          </Link>
          <Link
            to="/settings/$category"
            params={{ category: "privacy" }}
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)]"
          >
            Datenschutz &amp; Freigaben öffnen
          </Link>
        </div>
      </Section>

      <Section title="KI-Zugriffe & Protokoll">
        <p className="text-sm text-muted-foreground">
          Anbieter, Modell, Datenzugriffe und Aktionsstatus der KI sind transparent einsehbar;
          KI-Aktionen und Datenzugriffe werden protokolliert.
        </p>
        <Link
          to="/ai"
          className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)]"
        >
          KI-Einstellungen &amp; Aktivitätsprotokoll öffnen
        </Link>
      </Section>

      <Section title="Datenhoheit: Konto-Daten exportieren">
        <p className="text-sm text-muted-foreground">
          Lädt alle dein Konto betreffenden Daten (Profil, Trainings, Gesundheit, Tagesstatistiken,
          Läufe, Erfolge, Programme, Coach-Ratschläge, Postfach) als JSON-Datei. Die Abfrage liest
          nur deine eigenen Zeilen — es werden keine Daten weitergegeben.
        </p>
        <p className="text-xs text-muted-foreground">
          Ehrlich: Übertragen in ein anderes Konto und die endgültige Konto-Löschung gehören in die
          spätere Datenbankphase und werden hier bewusst nicht angeboten.
        </p>
        <button
          type="button"
          onClick={() => {
            void handleExport();
          }}
          disabled={!userId || exportState.status === "loading"}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="size-4" aria-hidden="true" />
          {exportState.status === "loading" ? "Export läuft…" : "Konto-Daten exportieren"}
        </button>
        {exportState.status === "done" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {exportState.summary}
          </p>
        ) : null}
        {exportState.status === "error" ? (
          <p role="alert" className="text-sm text-destructive">
            {exportState.message}
          </p>
        ) : null}
        {!userId ? (
          <p className="text-sm text-muted-foreground">
            Konto-Daten können erst nach dem Laden deines Profils exportiert werden.
          </p>
        ) : null}
      </Section>

      <Section title="Gerätelokale Daten & Wiederherstellung">
        <p className="text-sm text-muted-foreground">
          Backup-Export und -Import deiner gerätelokalen Alo-Daten sowie Nutzungszähler findest du
          unter „Meine Alo-Daten“.
        </p>
        <Link
          to="/settings/$category"
          params={{ category: "alo-lokal" }}
          className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-[var(--menu-accent)]"
        >
          Meine Alo-Daten öffnen
        </Link>
      </Section>

      <Section title="Geräte & Sitzungen">
        <p className="text-sm text-muted-foreground">
          <ShieldCheck className="mr-1 inline size-4" aria-hidden="true" />
          Eine Geräte- und Sitzungsverwaltung am Konto braucht Datenbank- und Auth-Funktionen und
          ist für die spätere Datenbankphase geplant. Bis dahin wird sie hier bewusst nicht
          simuliert.
        </p>
      </Section>
    </SettingsFlow>
  );
}
