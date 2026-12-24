import type { ReactNode } from "react";
import { MarketplaceIcon } from "./MarketplaceIcon";
import type { MarketplaceAuthoredManifest } from "@/lib/marketplace-authoring";

/** Same app frame before and after personal installation. Studio controls stay outside. */
export function MarketplaceAppSurface({
  manifest,
  title,
  children,
}: {
  manifest: MarketplaceAuthoredManifest;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-3xl bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 sm:pt-8">
      <header className="flex items-center gap-3 pr-14">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
          <MarketplaceIcon icon={manifest.icon} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          {title}
          <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">
            {manifest.description}
          </p>
        </div>
      </header>
      {children}
    </main>
  );
}
