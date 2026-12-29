import { useEffect, useRef, type RefObject } from "react";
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
