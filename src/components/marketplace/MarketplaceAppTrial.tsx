import { useEffect, useRef, useState } from "react";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import type { MarketplaceAuthoredManifest } from "@/lib/marketplace-authoring";

/**
 * Tries an app before it is installed: nothing typed is kept and no action runs. The server is
 * asked first, so a version that was taken back can no longer be opened from an old list.
 */
export function MarketplaceAppTrial({
  load,
}: {
  load: () => Promise<MarketplaceAuthoredManifest>;
}) {
  const [state, setState] = useState<"closed" | "loading" | "gone" | MarketplaceAuthoredManifest>(
    "closed",
  );
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  const open = () => {
    setState("loading");
    load().then(
      (manifest) => shown.current && setState(manifest),
      () => shown.current && setState("gone"),
    );
  };
  if (typeof state === "object")
    return (
      <section className="mt-4 rounded-2xl border border-border/70 bg-card/60 p-4">
        <h3 className="text-sm font-bold">Zum Ausprobieren</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Testeingaben werden nicht gespeichert, Alo-Aktionen sind ausgeschaltet.
        </p>
        <MarketplaceManifestView manifest={state} preview />
      </section>
    );
  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={state === "loading"}
        onClick={open}
        className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        {state === "loading" ? "Wird geprüft …" : "Vor der Installation ausprobieren"}
      </button>
      {state === "gone" && (
        <p role="alert" className="mt-2 text-sm text-muted-foreground">
          Diese Version ist gerade nicht verfügbar oder wurde zurückgezogen.
        </p>
      )}
    </div>
  );
}
