import { ArrowLeft, HeartPulse, Watch, type LucideIcon } from "lucide-react";
import { SettingsFlow } from "./SettingsFlow";
import { SettingsIcon } from "./SettingsPieces";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { HealthConnectPanel } from "@/components/HealthConnectPanel";
import { SmartwatchPanel } from "@/components/SmartwatchPanel";
import { DesignView } from "@/components/DesignView";
import { MiraAppSettingsControls } from "@/components/mira/MiraAppSettingsControls";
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
        icon={HeartPulse}
        turn={-40}
      >
        <HealthConnectPanel />
      </SettingsBlock>
      <SettingsBlock
        title="Smartwatch"
        description="Gerät koppeln, Daten importieren und synchronisieren"
        icon={Watch}
        turn={0}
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
          <SettingsFlow>{sections}</SettingsFlow>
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
          <SettingsFlow>{sections}</SettingsFlow>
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
      <MiraAppSettingsControls userId={userId} />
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
  turn,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  turn: number;
  children: ReactNode;
}) {
  return (
    <section data-preference={title}>
      <div className="settings-place">
        <SettingsIcon icon={icon} turn={turn} />
        <div className="settings-words">
          <h2>{title}</h2>
          <span>{description}</span>
        </div>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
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
