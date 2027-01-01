import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MiraSpark } from "@/components/mira/MiraSpark";
import { scrollMotion } from "@/lib/alo-motion";
import type { RunwareCapability } from "@/lib/runware";
import "@/components/mira/mira-creating.css";

const DOING: Record<RunwareCapability, string> = {
  text: "Mira schreibt",
  "image-generation": "Mira malt dein Bild",
  "image-editing": "Mira bearbeitet dein Bild",
  "image-upscale": "Mira schärft dein Bild",
  "audio-generation": "Mira erzeugt deinen Ton",
  "3d-generation": "Mira formt dein 3D-Modell",
  "image-analysis": "Mira sieht sich dein Bild an",
};

const parts = (count: number) =>
  Array.from({ length: count }, (_, index) => (
    <i key={index} style={{ "--i": index } as CSSProperties} />
  ));

/** The glowing surface alone, also shown until a finished picture has been loaded. */
export function MiraCanvas({ children, sound = false }: { children?: ReactNode; sound?: boolean }) {
  return (
    <div className="mc-canvas" aria-hidden="true">
      <div className="mc-light">{parts(4)}</div>
      <div className="mc-grid" />
      <div className="mc-wave" />
      <div className="mc-motes">{parts(12)}</div>
      {sound && <div className="mc-sound">{parts(15)}</div>}
      {children}
      {!sound && (
        <div className="mc-spark">
          <MiraSpark onDark />
        </div>
      )}
    </div>
  );
}

/**
 * Mira is making something. Shown only while the job is really running. How far it is nobody
 * knows, so there are measured seconds and never a percentage.
 */
export function MiraCreating({
  capability,
  prompt,
  source,
}: {
  capability: RunwareCapability;
  prompt?: string;
  /** The picture being worked on glows through the light. */
  source?: string;
}) {
  const [seconds, setSeconds] = useState(0);
  const here = useRef<HTMLElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView({ block: "center", behavior: scrollMotion() });
  }, []);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <figure ref={here} className="mc-creating" data-capability={capability}>
      <div className="mc-frame">
        <MiraCanvas sound={capability === "audio-generation"}>
          {source && <img className="mc-source" src={source} alt="" />}
        </MiraCanvas>
      </div>
      <figcaption>
        <strong role="status">{DOING[capability]}</strong>
        <span aria-hidden="true">{seconds} s</span>
        {prompt && <p>{prompt}</p>}
      </figcaption>
    </figure>
  );
}
