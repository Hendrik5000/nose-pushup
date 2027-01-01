import { MiraMark } from "@/components/mira/MiraMark";
import { SettingsFlow } from "./SettingsFlow";
import { lazyPart } from "@/components/alo/lazy-part";
import { SocialArea } from "@/components/social/SocialArea";
import { useSocialReady } from "@/components/social/useSocialReady";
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
 * Ehrlich: Sichtbarkeit und die Geräteliste mit einzelnem Abmelden brauchen den noch nicht
 * freigegebenen Datenbankteil (docs/security/alo-2027) und bleiben bis dahin ausgeblendet. Die
 * Account-Löschung wird bewusst nicht angeboten. Alle anderen Geräte auf einmal abmelden geht
 * über Supabase Auth.
 */
import { useEffect, useMemo, useState } from "react";
import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  getAloOwner,
  getAloOwnerEpoch,
  subscribeAloOwner,
} from "@/lib/alo-store";
import {
  readAloSecuritySummary,
  revokeAloMiraContext,
  type AloSecuritySummary,
} from "@/lib/alo-security-summary";
import { Link } from "@tanstack/react-router";
import {
  Database,
  Download,
  HeartPulse,
  MessagesSquare,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { SettingsFold } from "./SettingsFold";
import { SettingsIcon, SettingsPlace, settingsTone } from "./SettingsPieces";
import { supabase } from "@/integrations/supabase/client";
import {
  accountDataFileName,
  collectAccountData,
  type AccountDataExport,
  type AccountExportClient,
} from "@/lib/account-data-export";

import { SignOutOtherDevices } from "./SignOutOtherDevices";
import { accountExportFeedback, createAccountExportGate } from "@/lib/account-export-feedback";

const SocialPrivacy = lazyPart(() =>
  import("@/components/social/SocialPrivacy").then((part) => part.SocialPrivacy),
);
const AccountDevices = lazyPart(() =>
  import("@/components/social/AccountDevices").then((part) => part.AccountDevices),
);

/** The single list replaces the note that there is none. */
function Devices() {
  if (useSocialReady()) return <AccountDevices />;
  return (
    <p className="text-sm text-muted-foreground">
      <ShieldCheck className="mr-1 inline size-4" aria-hidden="true" />
      Eine Liste deiner angemeldeten Geräte gibt es noch nicht. Du kannst aber alle anderen Geräte
      auf einmal abmelden.
    </p>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      data-preference={title}
      tabIndex={-1}
      className="rounded-2xl border border-border bg-card/50 p-4"
    >
      <h2 className="text-sm font-bold">{title}</h2>
      <div className="mt-3 space-y-2">{children}</div>
    </section>
  );
}

export function SecurityCenterPanel({ userId }: { userId: string | null }) {
  return <AccountSecurityCenter key={userId ?? "none"} userId={userId} />;
}

function AccountSecurityCenter({ userId }: { userId: string | null }) {
  const [summary, setSummary] = useState<AloSecuritySummary | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const refresh = () => {
      try {
        setSummary(userId ? readAloSecuritySummary(userId) : null);
        setSummaryError("");
      } catch {
        setSummary(null);
        setSummaryError("Freigaben auf diesem Gerät konnten nicht gelesen werden.");
      }
    };
    refresh();
    window.addEventListener(ALO_EVENT, refresh);
    window.addEventListener(ALO_REMOTE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(ALO_EVENT, refresh);
      window.removeEventListener(ALO_REMOTE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId]);
  const revoke = () => {
    if (!userId) return;
    try {
      setSummary(revokeAloMiraContext(userId));
      setNotice("Mira-Datenfreigaben auf diesem Gerät widerrufen.");
      setConfirmRevoke(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Widerruf nicht bestätigt.");
    }
  };
  const exportGate = useMemo(() => createAccountExportGate(getAloOwner, getAloOwnerEpoch), []);
  const [exportState, setExportState] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "done"; summary: string; partial: boolean }
    | { status: "error"; message: string }
  >({ status: "idle" });
  useEffect(() => {
    const unsubscribe = subscribeAloOwner(() => {
      exportGate.invalidate();
      setExportState({ status: "idle" });
    });
    return () => {
      unsubscribe();
      exportGate.invalidate();
    };
  }, [exportGate]);

  const handleExport = async () => {
    if (!userId) return;
    const ticket = exportGate.begin(userId);
    if (!ticket) return;
    setExportState({ status: "loading" });
    try {
      const data = await collectAccountData(supabase as unknown as AccountExportClient, userId);
      if (!exportGate.current(ticket, userId)) return;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = accountDataFileName();
      if (!exportGate.current(ticket, userId)) {
        URL.revokeObjectURL(url);
        return;
      }
      try {
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
      setExportState({ status: "done", ...accountExportFeedback(data) });
    } catch {
      if (exportGate.current(ticket, userId)) {
        setExportState({
          status: "error",
          message: "Konto-Daten konnten nicht exportiert werden.",
        });
      }
    } finally {
      exportGate.finish(ticket);
    }
  };

  return (
    <SettingsFlow>
      <Section title="Auf diesem Gerät">
        {summary && summary.userId === userId ? (
          <dl className="settings-facts" {...settingsTone(-40)}>
            <div>
              <SettingsIcon icon={HeartPulse} turn={-40} />
              <dt>Mira sieht Training und Gesundheit</dt>
              <dd data-on={summary.training || undefined}>{summary.training ? "Ja" : "Nein"}</dd>
            </div>
            <div>
              <SettingsIcon icon={MessagesSquare} turn={140} />
              <dt>Mira sieht Nexus-Räume</dt>
              <dd data-on={summary.nexusRoomCount > 0 || undefined}>
                {summary.nexusRoomCount || "Keine"}
              </dd>
            </div>
            <div>
              <SettingsIcon icon={RefreshCw} turn={0} />
              <dt>Abgleich mit anderen Geräten</dt>
              <dd data-on={summary.workspaceSync || undefined}>
                {summary.workspaceSync ? "An" : "Aus"}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            {summaryError || "Kein aktueller Kontostatus verfügbar."}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Zeigt nur die Einstellungen dieses Geräts, nicht was früher schon an KI-Anbieter ging.
        </p>
        {summary &&
          (summary.training || summary.nexusRoomCount > 0) &&
          (confirmRevoke ? (
            <div className="space-y-2 rounded-xl bg-secondary/60 p-3">
              <p className="text-sm">
                Training/Gesundheit und ausgewählte Nexus-Räume für künftige Mira-Anfragen auf
                diesem Gerät sperren? Bereits übertragene Daten werden dadurch nicht gelöscht.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-xl bg-foreground px-3 text-background"
                  onClick={revoke}
                >
                  Ja, Freigaben widerrufen
                </button>
                <button
                  type="button"
                  className="min-h-11 px-3"
                  onClick={() => setConfirmRevoke(false)}
                >
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="min-h-11 rounded-xl border border-border px-3 text-sm font-medium"
              onClick={() => setConfirmRevoke(true)}
            >
              Mira-Freigaben widerrufen
            </button>
          ))}
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
      </Section>
      <Section title="Freigaben & Protokoll">
        <div className="settings-list">
          <Link
            to="/settings/apps/$appId"
            params={{ appId: "mira" }}
            search={{ from: "/ai" }}
            className="settings-place"
          >
            <SettingsPlace icon={MiraMark} turn={115} title="Mira-Datenfreigaben">
              Was Mira beim Antworten sehen darf
            </SettingsPlace>
          </Link>
          <Link
            to="/settings/$category"
            params={{ category: "privacy" }}
            className="settings-place"
          >
            <SettingsPlace icon={ShieldCheck} turn={-60} title="Datenschutz & Freigaben">
              Was Freunde von dir sehen
            </SettingsPlace>
          </Link>
          <Link to="/ai" className="settings-place">
            <SettingsPlace icon={MiraMark} turn={40} title="KI-Anbieter & Protokoll">
              In Mira unter „Mira-Einstellungen“
            </SettingsPlace>
          </Link>
          <Link
            to="/settings/$category"
            params={{ category: "alo-lokal" }}
            className="settings-place"
          >
            <SettingsPlace icon={Database} turn={95} title="Meine Alo-Daten">
              Backup dieses Geräts sichern und wiederherstellen
            </SettingsPlace>
          </Link>
        </div>
      </Section>

      <Section title="Geräte und Konto">
        <SettingsFold
          icon={MonitorSmartphone}
          turn={0}
          title="Geräte & Sitzungen"
          state="Andere Geräte abmelden"
        >
          <Devices />
          {userId && <SignOutOtherDevices key={userId} />}
        </SettingsFold>
        <SettingsFold
          icon={Download}
          turn={95}
          title="Konto-Daten exportieren"
          state="Als Datei herunterladen"
        >
          <p className="text-sm text-muted-foreground">
            Lädt deine Konto-Daten als Datei herunter. Sie enthält persönliche Daten, bewahre sie
            sicher auf.
          </p>
          <button
            type="button"
            onClick={() => {
              void handleExport();
            }}
            disabled={!userId || exportState.status === "loading"}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold transition hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" aria-hidden="true" />
            {exportState.status === "loading" ? "Export läuft…" : "Konto-Daten exportieren"}
          </button>
          {exportState.status === "done" ? (
            <div role="status" className="rounded-xl border border-border p-3 text-sm">
              <p className="font-semibold">
                {exportState.partial ? "Teilweiser Export angestoßen" : "Download angestoßen"}
              </p>
              <p className="mt-1 text-muted-foreground">{exportState.summary}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ob die Datei gespeichert wurde, prüfst du in deinen Downloads.
              </p>
            </div>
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
          <details className="alo-fold">
            <summary>Was die Datei enthält</summary>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                Profil, Training, Gesundheit, Tagesstatistiken, Läufe, Erfolge, Pläne, Saison,
                Battles, Freundschaften, Club, Postfach und deine eigenen Nachrichten.
              </p>
              <p>
                Nicht enthalten sind hochgeladene Dateien, Gym-Partner-Sätze, Geräteschlüssel und
                Nachrichten anderer. Es ist also keine vollständige Kontosicherung.
              </p>
              <p>
                Daten in ein anderes Konto übertragen oder das Konto endgültig löschen geht hier
                noch nicht.
              </p>
            </div>
          </details>
        </SettingsFold>
        {userId && (
          <SocialArea>
            <SettingsFold
              icon={Users}
              turn={140}
              title="Sichtbarkeit & Kontakte"
              state="Wer dich findet und dir schreiben kann"
            >
              <SocialPrivacy key={userId} />
            </SettingsFold>
          </SocialArea>
        )}
        <SettingsFold
          icon={ShieldCheck}
          turn={-60}
          title="Sensible Aktionen"
          state="Passieren nie ohne deine Bestätigung"
        >
          <p className="text-sm text-muted-foreground">
            Löschen, Abmelden, Zurücksetzen, Bezahlen und das Entziehen von Freigaben brauchen immer
            deine Bestätigung. Mira führt so etwas nie allein aus.
          </p>
        </SettingsFold>
      </Section>
    </SettingsFlow>
  );
}
