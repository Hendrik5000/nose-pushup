import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import type { MiraVoiceConversationPhase } from "@/lib/mira-voice-conversation";

/**
 * Mira's face while she listens and speaks. `beat` changes with every word the browser reports:
 * she swells and a ring leaves her. It is no measured volume, and nothing pretends it is.
 */
export function MiraVoiceOrb({ phase, beat }: { phase: MiraVoiceConversationPhase; beat: number }) {
  const body = useRef<HTMLSpanElement>(null);
  const halo = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!beat || prefersReducedMotion()) return;
    body.current?.animate(
      { scale: ["1", "1.08", "1"], easing: "ease-out" },
      { duration: phase === "speaking" ? 260 : 340 },
    );
    halo.current?.animate(
      { scale: ["1", beat % 2 ? "1.11 1.05" : "1.05 1.11", "1"], easing: "ease-out" },
      { duration: 420 },
    );
  }, [beat, phase]);
  return (
    <div className="mira-voice-orb" data-phase={phase} aria-hidden="true">
      {phase === "speaking" && (
        <span ref={halo} className="mira-voice-halo">
          <i />
          <i />
        </span>
      )}
      {beat > 0 && <span key={beat} className="mira-voice-beat" />}
      <span ref={body} className="mira-voice-body">
        <span className="mira-voice-flow">
          <i />
          <i />
          <i />
        </span>
        <span className="mira-voice-eyes">
          <i />
          <i />
        </span>
      </span>
      <svg className="mira-voice-spark" viewBox="0 0 24 24">
        <path d="M12 0c1.3 7.3 4.7 10.7 12 12-7.3 1.3-10.7 4.7-12 12-1.3-7.3-4.7-10.7-12-12 7.3-1.3 10.7-4.7 12-12Z" />
      </svg>
    </div>
  );
}
