import { useState, useSyncExternalStore } from "react";
import {
  disablePocketVoice,
  enablePocketVoice,
  getPocketVoiceStatus,
  pocketVoiceEnabled,
  removePocketVoiceDownload,
  subscribePocketVoice,
} from "@/lib/mira-pocket/live-voice";

const OFFLINE_LABEL = "KI-Stimme in Mira Live";

/** Optional 96 MB model + local WASM runtime. Nothing downloads before the user opts in. */
export function MiraPocketVoiceControl({ owner }: { owner: string }) {
  const phase = useSyncExternalStore(
    subscribePocketVoice,
    () => getPocketVoiceStatus(owner),
    () => getPocketVoiceStatus(""),
  );
  const enabled = pocketVoiceEnabled(owner);
  const [message, setMessage] = useState("");
  const loading = phase.phase === "loading";
  const progress = Math.floor((phase.loaded / phase.total) * 100);
  const label =
    phase.phase === "ready"
      ? "KI-Stimme bereit"
      : phase.phase === "slow"
        ? "Systemstimme aktiv · KI zu langsam"
        : phase.phase === "error"
          ? "Systemstimme aktiv · KI nicht verfügbar"
          : loading
            ? "KI-Stimme wird vorbereitet"
            : enabled
              ? "KI-Stimme noch nicht bereit"
              : "Systemstimme · KI-Stimme optional";
  return (
    <details className="mx-auto mt-2 max-w-[min(100%,24rem)] text-center text-sm text-muted-foreground">
      <summary className="cursor-pointer rounded-full px-3 py-2">{label}</summary>
      <section aria-label={OFFLINE_LABEL} className="space-y-2 px-2 py-2 text-xs">
        <p>
          Deutsche Pocket-TTS-Stimme (Beta). Einmaliger Download: rund 110 MB einschließlich
          Laufzeit. Antworten werden lokal synthetisiert. Bei zu langsamer Ausgabe oder Fehlern
          bleibt die bisherige Systemstimme verfügbar.
        </p>
        <p role="status">
          {loading
            ? progress >= 100
              ? "Modell wird geprüft und ein kurzer Geschwindigkeitstest läuft …"
              : `Modelldaten: ${progress} %`
            : message}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {phase.phase !== "ready" && !loading && (
            <button
              type="button"
              className="min-h-10 rounded-full border border-border px-3"
              onClick={() => {
                setMessage(
                  enablePocketVoice(owner) ? "" : "Auswahl konnte nicht gespeichert werden.",
                );
              }}
            >
              {enabled ? "KI-Stimme erneut laden" : "KI-Stimme laden"}
            </button>
          )}
          {(enabled || loading) && (
            <button
              type="button"
              className="min-h-10 rounded-full border border-border px-3"
              onClick={() => {
                disablePocketVoice(owner);
                setMessage("Systemstimme ausgewählt.");
              }}
            >
              {loading ? "Download abbrechen" : "Systemstimme verwenden"}
            </button>
          )}
          <button
            type="button"
            className="min-h-10 rounded-full border border-border px-3"
            onClick={() =>
              void removePocketVoiceDownload(owner).then(
                () => setMessage("Lokale Modelldaten entfernt."),
                () => setMessage("Modelldaten konnten nicht entfernt werden."),
              )
            }
          >
            Modelldaten löschen
          </button>
        </div>
        <p>
          <a
            className="underline"
            href="https://huggingface.co/prasadvittaldev/pocket-tts-german-onnx-int4"
            target="_blank"
            rel="noreferrer"
          >
            Pocket TTS · CC BY 4.0
          </a>{" "}
          (Kyutai, Export: Prasad Vittaldev; Stimme: Alba MacKenna).
        </p>
      </section>
    </details>
  );
}
