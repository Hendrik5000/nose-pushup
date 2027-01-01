import { AudioLines } from "lucide-react";
import { liquidMetal } from "@/components/alo/CraftLight";
import "@/mira-voice.css";

type MiraVoiceButtonProps = { away: boolean; disabled: boolean; onStart: () => void };

/**
 * The last button of Mira's composer: one tap and she listens. As soon as there is something to
 * send it folds away, and the buttons before it slide to the right.
 */
export function MiraVoiceButton({ away, disabled, onStart }: MiraVoiceButtonProps) {
  return (
    <button
      type="button"
      className="mira-voice-start"
      aria-label="Sprachgespräch mit Mira starten"
      title="Mit Mira sprechen"
      data-away={away || undefined}
      disabled={disabled}
      onClick={onStart}
      {...liquidMetal}
    >
      <AudioLines aria-hidden="true" />
    </button>
  );
}
