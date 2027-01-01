import type { ReactNode } from "react";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import { PublicIntro } from "@/components/film/PublicIntro";
import { AppNavigation } from "@/components/TopNav";

/** Gives public, standalone app routes the same app-specific navigation shell as authenticated routes. */
export function StandaloneAppShell({ children }: { children: ReactNode }) {
  return (
    <div className="alo-public-app-shell min-h-[100dvh]">
      <AppNavigation />
      {/* Oeffentliche Apps stuerzen nicht die ganze Seite ab — ehrlicher Fallback statt weißer Seite Seite. */}
      <div className="alo-module-surface">
        <PublicIntro />
        <AloErrorBoundary section="Diese Seite">{children}</AloErrorBoundary>
      </div>
    </div>
  );
}
