import {
  ArrowLeft,
  HeartPulse,
  Watch,
  PawPrint,
  ShieldCheck,
  Mic,
  Send,
  ChevronRight,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { HealthConnectPanel } from "@/components/HealthConnectPanel";
import { MiraContextControls } from "@/components/alo/MiraContextControls";
import { MiraSentData } from "@/components/alo/MiraSentData";
import { SmartwatchPanel } from "@/components/SmartwatchPanel";
import { DesignView } from "@/components/DesignView";
import { AiProviderSettings } from "@/components/AiProviderSettings";
import { MiraPetSettings } from "@/components/mira/MiraCompanion";
import { MiraSpeechPrivacySettings } from "@/components/mira/MiraSpeechPrivacySettings";
import "./mira-settings-route.css";
import "./alo-settings-surface.css";
import {
  getAppSettingsEntry,
  type AppSettingsReturnTarget,
  type FullScreenAppSettingsId,
} from "@/lib/app-settings";
import type { ReactNode } from "react";

export function AppSettingsPage({
  appId,
  userId,
  returnTo,
}: {
  appId: FullScreenAppSettingsId;
  userId: string;
  returnTo: AppSettingsReturnTarget;
}) {
  const app = getAppSettingsEntry(appId)!;
  if (appId === "mira") {
    return <MiraSettingsRoute userId={userId} returnTo={returnTo} />;
  }
  const sections = (
    <>
      <SettingsBlock
        title="Health Connect"
        description="Zugriff, manuelle Werte und automatische Aktualisierung"
        icon={<HeartPulse className="h-5 w-5" aria-hidden="true" />}
      >
        <HealthConnectPanel />
      </SettingsBlock>
      <SettingsBlock
        title="Smartwatch"
        description="Gerät koppeln, Daten importieren und synchronisieren"
        icon={<Watch className="h-5 w-5" aria-hidden="true" />}
      >
        <SmartwatchPanel userId={userId} />
      </SettingsBlock>
    </>
  );

  return (
    <>
      <DesignView variant="classic">
        <main
          data-preferences={appId}
          className="classic-only mx-auto flex min-h-[100dvh] w-full flex-col gap-4 px-4 pt-5 pb-28 sm:px-8"
        >
          <AppSettingsHeader
            appTitle={app.title}
            description={app.description}
            returnTo={returnTo}
          />
          <div className="space-y-3">{sections}</div>
        </main>
      </DesignView>
      <DesignView variant="sport">
        <main
          data-preferences={appId}
          className="sport-only mx-auto flex min-h-[100dvh] w-full flex-col gap-4 px-5 py-6 pb-28 sm:px-8"
        >
          <AppSettingsHeader
            appTitle={app.title}
            description={app.description}
            returnTo={returnTo}
          />
          <div className="space-y-3">{sections}</div>
        </main>
      </DesignView>
    </>
  );
}

function MiraSettingsRoute({
  userId,
  returnTo,
}: {
  userId: string;
  returnTo: AppSettingsReturnTarget;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** The data is only read once someone wants to see it. */
  const [sentOpen, setSentOpen] = useState(false);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  return (
    <main className="alo-mira-preferences" data-preferences="mira">
      <AppPageHeader
        title="Mira-Einstellungen"
        titleRef={titleRef}
        back={<AppSettingsBackLink returnTo={returnTo} />}
      />
      <AiProviderSettings userId={userId} compactRoute />
      <div className="alo-mira-preferences-extras">
        <details className="alo-provider-disclosure alo-mira-preference-detail">
          <summary>
            <PawPrint size={18} aria-hidden="true" />
            <span>Alo Pets</span>
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          <MiraPetSettings userId={userId} />
        </details>
        <details className="alo-provider-disclosure alo-mira-preference-detail">
          <summary>
            <Mic size={18} aria-hidden="true" />
            <span>Spracheingabe</span>
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          <MiraSpeechPrivacySettings />
        </details>
        <details className="alo-provider-disclosure alo-mira-preference-detail">
          <summary>
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Datenfreigaben</span>
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          <MiraContextControls userId={userId} />
        </details>
        <details
          className="alo-provider-disclosure alo-mira-preference-detail"
          onToggle={(event) => setSentOpen(event.currentTarget.open)}
        >
          <summary>
            <Send size={18} aria-hidden="true" />
            <span>Daten, die beim Senden mitgehen</span>
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          {sentOpen && <MiraSentData userId={userId} />}
        </details>
      </div>
    </main>
  );
}

function AppSettingsHeader({
  appTitle,
  description,
  returnTo,
}: {
  appTitle: string;
  description: string;
  returnTo: AppSettingsReturnTarget;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, [appTitle]);

  return (
    <AppPageHeader
      title={appTitle}
      titleRef={titleRef}
      subtitle={description}
      back={<AppSettingsBackLink returnTo={returnTo} />}
      actions={<AloHomeLink iconOnly />}
    />
  );
}

function SettingsBlock({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-preference={title}>
      <div className="flex items-start gap-3">
        {icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--menu-accent-soft)] text-[var(--menu-accent-text)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-bold">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className={`${icon ? "mt-4" : "mt-3"} space-y-3`}>{children}</div>
    </section>
  );
}

function AppSettingsBackLink({ returnTo }: { returnTo: AppSettingsReturnTarget }) {
  const className = "alo-page-header-button";
  const icon = <ArrowLeft size={18} aria-hidden="true" />;
  if (returnTo === "/ai") {
    return (
      <Link to="/ai" aria-label="Zurück zu Mira" title="Zurück zu Mira" className={className}>
        {icon}
      </Link>
    );
  }
  if (returnTo === "/health") {
    return (
      <Link
        to="/health"
        aria-label="Zurück zu Health"
        title="Zurück zu Health"
        className={className}
      >
        {icon}
      </Link>
    );
  }
  return (
    <Link
      to="/settings/$category"
      params={{ category: "apps" }}
      aria-label="Zurück zu Apps"
      title="Zurück zu Apps"
      className={className}
    >
      {icon}
    </Link>
  );
}
