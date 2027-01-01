import { VoiceGlow } from "@/components/alo/CraftLight";
import { useState, useSyncExternalStore } from "react";
import { Captions, ChevronDown, Mic, MicOff, Square, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MiraPocketVoiceControl } from "@/components/mira/MiraPocketVoiceControl";
import { MiraVoiceOrb } from "@/components/mira/MiraVoiceOrb";
import { MiraVoiceTranscript } from "@/components/mira/MiraVoiceTranscript";
import type { MiraVoiceConversationPhase } from "@/lib/mira-voice-conversation";
import type { MiraVoiceTranscriptStore } from "@/lib/mira-voice-transcript";
import "@/mira-voice.css";

type MiraVoiceConversationDialogProps = {
  owner?: string;
  open: boolean;
  phase: MiraVoiceConversationPhase;
  transcript: MiraVoiceTranscriptStore;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onStart: () => void;
  onStop: () => void;
  onInterruptSpeech: () => void;
  onSmall: () => void;
};

const STATUS: Record<MiraVoiceConversationPhase, string> = {
  connecting: "Mikrofon wird verbunden …",
  preparing: "Mira holt Luft …",
  listening: "Ich höre zu.",
  thinking: "Mira denkt nach …",
  speaking: "Mira spricht. Du kannst sie unterbrechen.",
  error: "Das Gespräch ist angehalten.",
  idle: "Das Mikrofon ist aus.",
};

export function MiraVoiceConversationDialog({
  owner,
  open,
  phase,
  transcript,
  error,
  onOpenChange,
  onStart,
  onStop,
  onInterruptSpeech,
  onSmall,
}: MiraVoiceConversationDialogProps) {
  const { beat, lines, said, ...now } = useSyncExternalStore(
    transcript.subscribe,
    transcript.get,
    transcript.get,
  );
  const [textVisible, setTextVisible] = useState(true);

  const active = phase !== "idle" && phase !== "error";
  // Words that were not sent before the microphone went off are not part of the conversation.
  const heard = active ? now.heard : "";
  const started = lines.length > 0 || heard !== "";
  const micAction = phase === "speaking" ? onInterruptSpeech : active ? onStop : onStart;
  const micLabel =
    phase === "speaking"
      ? "Mira unterbrechen und weiter zuhören"
      : active
        ? "Sprachgespräch beenden und Mikrofon ausschalten"
        : "Sprachgespräch mit Mira starten";
  const MicIcon = phase === "speaking" ? Square : active ? Mic : MicOff;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="mira-voice-dialog !fixed !inset-0 !z-[95] !m-0 !max-w-none !translate-x-0 !translate-y-0 !rounded-none !border-0"
        data-text={(textVisible && started) || undefined}
        data-phase={phase}
      >
        <DialogTitle className="sr-only">Sprachgespräch mit Mira</DialogTitle>
        <DialogDescription className="sr-only">
          Sprich mit Mira und hör ihre Antwort. Du kannst sie jederzeit unterbrechen oder zum
          Textchat zurückkehren.
        </DialogDescription>

        <button
          type="button"
          className="mira-voice-small"
          aria-label="Gespräch verkleinern und weiter sprechen"
          title="Gespräch verkleinern und weiter sprechen"
          onClick={onSmall}
        >
          <ChevronDown aria-hidden="true" />
        </button>
        <div className="mira-voice-face">
          <MiraVoiceOrb phase={phase} beat={beat} />
          {phase === "listening" && <VoiceGlow beat={beat} />}
          <p className="mira-voice-status" aria-live="polite">
            {phase === "listening" && !started ? "Ich höre zu. Sprich einfach los." : STATUS[phase]}
          </p>
          {owner && open && <MiraPocketVoiceControl owner={owner} />}
          {error && (
            <p role="alert" className="mira-voice-error">
              {error}
            </p>
          )}
        </div>

        {textVisible && started && (
          <MiraVoiceTranscript
            lines={lines}
            heard={heard}
            said={said}
            thinking={phase === "thinking"}
          />
        )}

        <div className="mira-voice-controls">
          <button
            type="button"
            onClick={() => setTextVisible((visible) => !visible)}
            aria-label="Transkript"
            title="Transkript"
            aria-pressed={textVisible}
          >
            <Captions aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={micAction}
            aria-label={micLabel}
            title={micLabel}
            className="mira-voice-mic"
            data-on={active || undefined}
          >
            <MicIcon key={phase === "speaking" ? "stop" : String(active)} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Zum Mira-Chat zurückkehren"
            title="Zum Mira-Chat zurückkehren"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
