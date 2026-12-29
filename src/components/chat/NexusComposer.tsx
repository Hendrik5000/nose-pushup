import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Dumbbell, Mic, Plus, Sparkles, X } from "lucide-react";
import { AttachFileButton, AttachImageButton } from "@/components/chat/NexusFriendFeatures";
import { QUICK_REPLIES, workoutShareTemplate } from "@/lib/chat-extras";
import type { LocalMessage } from "@/lib/local-chat";
import { nexusHue } from "@/lib/nexus-bubbles";
import { plainNexusText } from "@/lib/nexus-text";

type Props = Readonly<{
  /** Changes with the conversation, so an open tray never travels to another chat. */
  scope: string;
  active: boolean;
  draft: string;
  uploading: boolean;
  listening: boolean;
  draftBusy: boolean;
  imagesEnabled: boolean;
  todayReps: number;
  replyTo: LocalMessage | null;
  replyAuthor: string;
  onDraft: (value: string) => void;
  onSend: (text?: string) => void;
  onVoice: () => void;
  onAskMira: () => void;
  onAttach: (file: File) => void;
  /** Missing as long as only pictures can be sent. */
  onAttachFile?: (file: File) => void;
  onCancelReply: () => void;
}>;

/** One field and one button. Everything else waits behind the plus. */
export function NexusComposer({
  scope,
  active,
  draft,
  uploading,
  listening,
  draftBusy,
  imagesEnabled,
  todayReps,
  replyTo,
  replyAuthor,
  onDraft,
  onSend,
  onVoice,
  onAskMira,
  onAttach,
  onAttachFile,
  onCancelReply,
}: Props) {
  const trayId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [openScope, setOpenScope] = useState<string | null>(null);
  const trayOpen = active && openScope === scope;
  const closeTray = () => setOpenScope(null);
  const canSend = draft.trim().length > 0;

  useEffect(() => {
    const node = field.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`;
  }, [draft]);

  const replyId = replyTo?.id;
  useEffect(() => {
    if (!replyId) return;
    const frame = window.requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [replyId]);

  return (
    <form
      className="nx-composer"
      data-open={trayOpen || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (trayOpen) closeTray();
        else if (replyTo) onCancelReply();
      }}
    >
      {replyTo && (
        <div
          key={replyTo.id}
          className="nx-replying"
          style={{ "--nx-hue": nexusHue(replyTo.user_id) } as React.CSSProperties}
        >
          <span>
            Antwort auf: <strong>{replyAuthor}</strong>
            <small>{plainNexusText(replyTo.content) || replyTo.attachment_name || "Anhang"}</small>
          </span>
          <button type="button" aria-label="Antwort abbrechen" onClick={onCancelReply}>
            <X aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="nx-composer-row">
        <button
          type="button"
          className="nx-plus"
          aria-label={trayOpen ? "Auswahl schließen" : "Bild, Mira und Schnellantworten"}
          aria-expanded={trayOpen}
          aria-controls={trayOpen ? trayId : undefined}
          disabled={!active}
          onClick={() => setOpenScope(trayOpen ? null : scope)}
        >
          <Plus aria-hidden="true" />
        </button>
        <textarea
          ref={field}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder={!active ? "Chat wählen …" : replyTo ? "Antwort…" : "Nachricht…"}
          aria-label="Nachricht in Nexus Chat"
          rows={1}
          disabled={!active}
        />
        {canSend ? (
          <button
            key="send"
            type="submit"
            className="nx-send"
            disabled={!active}
            aria-label="Nachricht senden"
          >
            <ArrowUp aria-hidden="true" />
          </button>
        ) : (
          <button
            key="voice"
            type="button"
            className="nx-voice"
            disabled={!active}
            aria-pressed={listening}
            aria-label={listening ? "Spracheingabe beenden" : "Spracheingabe"}
            onClick={onVoice}
          >
            <Mic aria-hidden="true" />
          </button>
        )}
      </div>
      {trayOpen && (
        <div id={trayId} className="nx-tray">
          <div className="nx-tiles">
            <AttachImageButton
              enabled={imagesEnabled}
              busy={uploading}
              onPick={(file) => {
                closeTray();
                onAttach(file);
              }}
            />
            {onAttachFile && (
              <AttachFileButton
                busy={uploading}
                onPick={(file) => {
                  closeTray();
                  onAttachFile(file);
                }}
              />
            )}
            <button
              type="button"
              className="nx-tile"
              disabled={draftBusy}
              aria-label="Antwortentwurf bei Mira anfragen"
              onClick={onAskMira}
            >
              <span className="nx-tile-icon" data-tone="mira" data-busy={draftBusy || undefined}>
                <Sparkles aria-hidden="true" />
              </span>
              {draftBusy ? "Schreibt …" : "Mira-Entwurf"}
            </button>
            <button type="button" className="nx-tile" aria-pressed={listening} onClick={onVoice}>
              <span className="nx-tile-icon" data-tone="voice">
                <Mic aria-hidden="true" />
              </span>
              Diktieren
            </button>
            <button
              type="button"
              className="nx-tile"
              disabled={todayReps <= 0}
              title={
                todayReps > 0
                  ? "Erfasste Wiederholungen teilen"
                  : "Noch keine Wiederholungen erfasst"
              }
              onClick={() => {
                closeTray();
                onSend(workoutShareTemplate(todayReps));
              }}
            >
              <span className="nx-tile-icon" data-tone="workout">
                <Dumbbell aria-hidden="true" />
              </span>
              Workout teilen
            </button>
          </div>
          <p>Motivation als Entwurf</p>
          <div className="nx-quick">
            {["Stark gemacht!", "Lass uns zusammen trainieren!", "Du schaffst das!"].map((text) => (
              <button
                type="button"
                key={text}
                disabled={!!draft || !active || listening || draftBusy}
                onClick={() => {
                  onDraft(text);
                  closeTray();
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <p id={`${trayId}-quick`}>Schnell senden</p>
          <div className="nx-quick" role="group" aria-labelledby={`${trayId}-quick`}>
            {QUICK_REPLIES.map((reply) => (
              <button
                key={reply.id}
                type="button"
                title={reply.text}
                onClick={() => {
                  closeTray();
                  onSend(reply.text);
                }}
              >
                {reply.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
