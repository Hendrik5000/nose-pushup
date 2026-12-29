import type { ReactNode } from "react";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import { backgroundPart } from "@/components/alo/lazy-part";
import { AppNavigation } from "@/components/TopNav";

const PublicIntro = backgroundPart(
  () => import("@/components/film/PublicIntro").then((part) => part.PublicIntro),
  {},
);

/** Gives public, standalone app routes the same app-specific navigation shell as authenticated routes. */
export function StandaloneAppShell({ children }: { children: ReactNode }) {
  return (
    <div className="alo-public-app-shell min-h-[100dvh]">
      <AppNavigation />
      {/* Oeffentliche Apps stuerzen nicht die ganze Seite ab — ehrlicher Fallback statt weißer Seite Seite. */}
      <div className="alo-module-surface">
        <AloErrorBoundary section="Diese Seite">{children}</AloErrorBoundary>
      </div>
      <PublicIntro />
    </div>
  );
}
