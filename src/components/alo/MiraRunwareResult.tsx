import { useState } from "react";
import { CompareSlider } from "./CompareSlider";
import { MiraCanvas } from "@/components/mira/MiraCreating";
import { celebrate } from "@/lib/alo-alive";
import type { RunwareResult } from "@/lib/runware";
import { runwareCostLabel, safeRunwareMediaUrl } from "@/lib/runware-client";

/** The canvas stays until the picture is really there; a new one then develops out of the light. */
function Picture({ url, fresh, source }: { url: string; fresh: boolean; source?: string }) {
  const [state, setState] = useState<"loading" | "ready" | "gone">("loading");
  if (state === "gone")
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Das Bild ist nicht mehr abrufbar. Medienlinks laufen nach einigen Tagen ab.
      </p>
    );
  return (
    <div className="mc-picture" data-state={state} data-fresh={fresh || undefined}>
      {state === "loading" && <MiraCanvas />}
      {state === "ready" && source ? (
        <CompareSlider
          before={<img src={source} alt="" />}
          after={<img src={url} alt="Mira-Medienergebnis" referrerPolicy="no-referrer" />}
        />
      ) : (
        <img
          src={url}
          alt="Mira-Medienergebnis"
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            setState("ready");
            if (fresh) celebrate(event.currentTarget.parentElement);
          }}
          onError={() => setState("gone")}
        />
      )}
    </div>
  );
}

export function MiraRunwareResult({
  result,
  fresh = false,
  source,
}: {
  result: RunwareResult;
  /** Just made, not opened again from an older conversation. */
  fresh?: boolean;
  /** The picture it was made from, to compare the two. */
  source?: string;
}) {
  const url = safeRunwareMediaUrl(result.url);
  return (
    <section
      aria-label="Mira-Medienergebnis"
      className="mt-3 min-w-0 space-y-2 rounded-xl border border-border p-3"
    >
      <p className="break-words text-xs text-muted-foreground">
        Runware · {result.model} · {runwareCostLabel(result.cost)}
      </p>
      {url && result.kind === "image" && <Picture url={url} fresh={fresh} source={source} />}
      {url && result.kind === "audio" && (
        <audio src={url} controls preload="none" className="w-full max-w-full" />
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-xs font-semibold text-primary"
        >
          {result.kind === "model"
            ? "3D-Datei öffnen / speichern"
            : "Datei öffnen / auf Gerät speichern"}
        </a>
      )}
      {url && (
        <p className="text-xs text-muted-foreground">
          Medienlinks laufen ab (standardmäßig nach 7 Tagen). Für dauerhafte Aufbewahrung die Datei
          herunterladen. Geteilte Links sind für Empfänger abrufbar.
        </p>
      )}
    </section>
  );
}
