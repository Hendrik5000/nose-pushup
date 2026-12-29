import { useEffect, useState, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
export function VoiceLevel({ stream }: { stream: RefObject<MediaStream | null> }) {
  const wave = useRef<SVGPolylineElement>(null);
  const meter = useRef<HTMLMeterElement>(null);
  useEffect(() => {
    const source = stream.current;
    if (!source || !source.getAudioTracks().length || !window.AudioContext) return;
    let context: AudioContext | undefined;
    let interval: number | undefined;
    try {
      context = new AudioContext();
      const analyzer = context.createAnalyser();
      analyzer.fftSize = 512;
      context.createMediaStreamSource(source).connect(analyzer);
      const data = new Float32Array(analyzer.fftSize);
      interval = window.setInterval(
        () => {
          if (document.hidden || !meter.current) return;
          analyzer.getFloatTimeDomainData(data);
          if (wave.current && !prefersReducedMotion()) {
            wave.current.setAttribute(
              "points",
              Array.from(
                { length: 64 },
                (_, i) => i + "," + (10 - 9 * Math.max(-1, Math.min(1, data[i * 8] * 3))),
              ).join(" "),
            );
          }
          meter.current.value = Math.min(
            1,
            Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length) * 4,
          );
        },
        prefersReducedMotion() ? 400 : 80,
      );
    } catch {
      if (meter.current) meter.current.hidden = true;
    }
    return () => {
      window.clearInterval(interval);
      void context?.close().catch(() => {});
    };
  }, [stream]);
  return (
    <div>
      <svg
        aria-hidden="true"
        className="h-8 w-full motion-reduce:hidden"
        viewBox="0 0 63 20"
        preserveAspectRatio="none"
      >
        <polyline
          ref={wave}
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <meter ref={meter} min={0} max={1} aria-label="Mikrofonpegel" className="w-full" />
    </div>
  );
}

export function RecordingPlayback({
  src,
  label,
  preload,
}: {
  src: string;
  label?: string;
  preload?: "none" | "metadata";
}) {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playback = useRef<MediaStream | null>(null);
  function release() {
    playback.current?.getTracks().forEach((track) => track.stop());
    playback.current = null;
  }
  useEffect(() => release, [src]);
  return (
    <>
      <audio
        controls
        aria-label={label}
        preload={preload}
        src={src}
        className="w-full"
        onPlaying={(event) => {
          const element = event.currentTarget as HTMLAudioElement & {
            captureStream?: () => MediaStream;
          };
          if (!element.captureStream || playback.current) return;
          try {
            playback.current = element.captureStream();
            setPlaying(true);
          } catch {
            release();
          }
        }}
        onEnded={() => {
          release();
          setPlaying(false);
        }}
        onError={() => {
          release();
          setPlaying(false);
        }}
        onPause={() => {
          release();
          setPlaying(false);
        }}
        onTimeUpdate={({ currentTarget: audio }) =>
          setProgress(
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.currentTime / audio.duration
              : 0,
          )
        }
      />
      {playing && <VoiceLevel stream={playback} />}
      <progress max={1} value={progress} aria-label="Abspielposition" className="w-full" />
    </>
  );
}
