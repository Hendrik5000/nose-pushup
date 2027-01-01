import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, MessageCircle, X } from "lucide-react";
import { ContentActionButton } from "./ContentActionButton";
import { useNavigate } from "@tanstack/react-router";
import { MiraSpark } from "@/components/mira/MiraSpark";
import { useAutoGrowTextarea } from "@/hooks/useAutoGrowTextarea";
import {
  currentMiraSession,
  handoffToMira,
  readMiraDraft,
  type MiraDraftChoice,
} from "@/lib/mira-handoff";
import "./mira-handoff.css";

/** Closing the sheet leaves everything as it is, so only the two ways to go on are offered. */
const CHOICES = [
  ["append", "Dazuschreiben"],
  ["new", "Neuer Chat"],
] as const satisfies readonly (readonly [MiraDraftChoice, string])[];

export function MiraHandoff({
  userId,
  text,
  source,
  label = "Mit Mira besprechen",
  onNavigate,
  className = "text-xs font-semibold text-primary",
  iconOnly = false,
  withIcon,
}: {
  userId: string;
  text: string;
  source: string;
  label?: string;
  onNavigate?: () => void;
  className?: string;
  iconOnly?: boolean;
  withIcon?: boolean;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [incoming, setIncoming] = useState(text);
  const [existing, setExisting] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [choice, setChoice] = useState<MiraDraftChoice>("append");
  const [status, setStatus] = useState("");
  const begin = () => {
    try {
      const id = currentMiraSession();
      setSessionId(id);
      setExisting(readMiraDraft(id));
      setIncoming(text);
      setChoice("append");
      setStatus("");
      setOpen(true);
    } catch {
      setStatus("Mira-Entwurf konnte nicht gelesen werden. Es wurde nichts geändert.");
    }
  };
  const hasDraft = existing.trim() !== "";
  const confirm = () => {
    try {
      handoffToMira({ userId, sessionId, expectedDraft: existing, text: incoming, choice });
      setOpen(false);
      onNavigate?.();
      void navigate({ to: "/ai" });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Entwurf nicht gespeichert.");
    }
  };
  return (
    <>
      <ContentActionButton
        label={label}
        icon={MessageCircle}
        iconOnly={iconOnly}
        withIcon={withIcon}
        className={className}
        onClick={begin}
      />
      {!open && status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="mh-backdrop" />
          <Dialog.Content
            className="mh-sheet"
            onOpenAutoFocus={(event) => {
              // A phone keyboard would hide what this is about before anyone has read it.
              if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
          >
            <header className="mh-head">
              <span className="mh-spark" aria-hidden="true">
                <MiraSpark onDark />
              </span>
              <Dialog.Title>Mit Mira besprechen</Dialog.Title>
              <Dialog.Close className="mh-close" aria-label="Schließen">
                <X aria-hidden="true" />
              </Dialog.Close>
            </header>

            {hasDraft && (
              <fieldset className="mh-choice">
                <legend>In Mira wartet noch ein Text von dir</legend>
                <p tabIndex={0} role="group" aria-label="Dein Text in Mira" className="mh-existing">
                  {existing}
                </p>
                <div>
                  {CHOICES.map(([value, title]) => (
                    <label key={value}>
                      <input
                        type="radio"
                        name="mira-draft-choice"
                        value={value}
                        checked={choice === value}
                        onChange={() => setChoice(value)}
                      />
                      <span>{title}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <div className="mh-text">
              <span aria-hidden="true">
                {source.charAt(0).toLocaleUpperCase("de-DE") + source.slice(1)}
              </span>
              <HandoffText value={incoming} onChange={setIncoming} />
            </div>

            <button type="button" className="mh-go" disabled={!incoming.trim()} onClick={confirm}>
              {hasDraft && choice === "new" ? "In neuem Chat öffnen" : "In Mira öffnen"}
              <ArrowUpRight aria-hidden="true" />
            </button>
            <Dialog.Description className="mh-note">
              Mira bekommt nur diesen Text. Gesendet wird er erst, wenn du dort auf „Senden“ tippst.
            </Dialog.Description>
            {status && (
              <p role="alert" className="mh-status">
                {status}
              </p>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** Exactly what will stand in Mira's field; the same text is not shown a second time. */
function HandoffText({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useAutoGrowTextarea(field, value);
  return (
    <textarea
      ref={field}
      aria-label="Text für Mira bearbeiten"
      rows={3}
      value={value}
      placeholder="Was möchtest du Mira fragen?"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
