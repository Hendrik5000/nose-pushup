import { endMiraVoice } from "@/lib/mira-voice-session";
import { RecordingPlayback, VoiceLevel } from "./VoiceLevel";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  chooseNexusVoiceMime,
  nexusVoiceFileName,
  NEXUS_VOICE_MAX_BYTES,
  NEXUS_VOICE_MAX_MS,
  stopNexusVoiceTracks,
} from "@/lib/nexus-voice-recording";

type Props = { disabled: boolean; current: () => boolean; onSelect: (file: File) => Promise<void> };

/** A room audio draft is never persisted until the existing explicit room-share confirmation. */
export function RoomVoiceRecorder({ disabled, current, onSelect }: Props) {
  const generation = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = useRef<string | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "permission" | "recording" | "stopping" | "preview" | "attaching"
  >("idle");
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState("");
  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const dispose = useCallback(() => {
    generation.current++;
    clearTimer();
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    recorder.current = null;
    stopNexusVoiceTracks(stream.current);
    stream.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, [clearTimer]);
  useEffect(() => () => dispose(), [dispose]);
  function cancel() {
    dispose();
    setDraft(null);
    setError("");
    setPhase("idle");
  }
  async function start() {
    if (disabled || phase !== "idle" || !current()) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Audioaufnahme auf diesem Gerät nicht verfügbar.");
      return;
    }
    const mimeType = chooseNexusVoiceMime((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setError("Kein unterstütztes Audioaufnahmeformat.");
      return;
    }
    const ticket = ++generation.current;
    const valid = () => generation.current === ticket && current();
    setError("");
    setPhase("permission");
    try {
      endMiraVoice();
      const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (!valid()) {
        stopNexusVoiceTracks(media);
        return;
      }
      stream.current = media;
      const engine = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 64_000 });
      recorder.current = engine;
      const chunks: Blob[] = [];
      let bytes = 0;
      const stop = () => {
        if (!valid() || engine.state === "inactive") return;
        setPhase("stopping");
        engine.stop();
      };
      engine.ondataavailable = ({ data }) => {
        if (!valid() || !data.size) return;
        bytes += data.size;
        if (bytes > NEXUS_VOICE_MAX_BYTES) {
          cancel();
          setError("Aufnahme zu groß. Bitte kürzer aufnehmen.");
          return;
        }
        chunks.push(data);
      };
      engine.onerror = () => {
        if (!valid()) return;
        cancel();
        setError("Audioaufnahme abgebrochen.");
      };
      engine.onstop = () => {
        stopNexusVoiceTracks(media);
        if (!valid()) return;
        clearTimer();
        stream.current = null;
        recorder.current = null;
        const type = engine.mimeType || mimeType;
        const blob = new Blob(chunks, { type });
        const name = nexusVoiceFileName(type, blob.size);
        if (!name) {
          setPhase("idle");
          setError("Keine gültige Audioaufnahme. Bitte erneut versuchen.");
          return;
        }
        const file = new File([blob], name, { type });
        url.current = URL.createObjectURL(file);
        setDraft({ file, url: url.current });
        setPhase("preview");
      };
      engine.start(500);
      timer.current = setTimeout(stop, NEXUS_VOICE_MAX_MS);
      setPhase("recording");
    } catch {
      if (!valid()) return;
      cancel();
      setError("Mikrofon nicht verfügbar oder Berechtigung verweigert.");
    }
  }
  async function attach() {
    if (!draft || !current() || disabled || phase !== "preview") return;
    const ticket = generation.current;
    setPhase("attaching");
    try {
      await onSelect(draft.file);
      if (ticket === generation.current && current()) cancel();
    } catch {
      if (ticket === generation.current && current()) {
        setError("Aufnahme nicht übernommen.");
        setPhase("preview");
      }
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <p className="text-sm font-medium">Sprachnachricht (max. 45 Sekunden)</p>
      <p className="text-xs text-muted-foreground">
        Erst aufnehmen und anhören, dann ausdrücklich als Raumdatei teilen.
      </p>
      {phase === "idle" && (
        <button className="alo-btn" type="button" disabled={disabled} onClick={() => void start()}>
          Mikrofon starten
        </button>
      )}
      {phase === "permission" && <p role="status">Mikrofonfreigabe wird angefragt …</p>}
      {phase === "recording" && <VoiceLevel stream={stream} glow />}
      {phase === "recording" && (
        <button
          className="alo-btn-primary"
          type="button"
          onClick={() => {
            if (recorder.current?.state === "recording") {
              setPhase("stopping");
              recorder.current.stop();
            }
          }}
        >
          Aufnahme beenden
        </button>
      )}
      {phase === "stopping" && <p role="status">Aufnahme wird vorbereitet …</p>}
      {draft && (
        <RecordingPlayback
          key={draft.url}
          src={draft.url}
          label="Eigene Aufnahme anhören"
          preload="metadata"
        />
      )}
      {phase === "preview" && (
        <button className="alo-btn" type="button" disabled={disabled} onClick={() => void attach()}>
          Als Datei übernehmen
        </button>
      )}
      {phase !== "idle" && (
        <button className="alo-btn" type="button" disabled={phase === "attaching"} onClick={cancel}>
          Verwerfen
        </button>
      )}
      {error && (
        <p role="status" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
