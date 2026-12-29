import { memo, useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { ChevronDown, CircleAlert, Clock, Pin, Reply } from "lucide-react";
import { MessageLinkEmbeds } from "@/components/chat/MessageLinkEmbeds";
import { MessageFile, MessageImage } from "@/components/chat/NexusFriendFeatures";
import { NexusReplyPreview } from "@/components/chat/NexusReplyPreview";
import { NexusText } from "@/components/chat/NexusText";
import { formatTime, initials } from "@/components/chat/types";
import { isWithdrawnMessage } from "@/lib/chat-backend";
import type { LocalMessage } from "@/lib/local-chat";
import { isNexusEmojiOnly, nexusHue, type NexusReactionGroup } from "@/lib/nexus-bubbles";
import {
  NEXUS_HOLD_MS,
  NEXUS_PRESS_IDLE,
  nexusPress,
  type NexusPressEvent,
} from "@/lib/nexus-press";
import type { NexusOutgoing } from "@/lib/nexus-outbox";
import { onlyNexusEmbedLinks } from "@/lib/nexus-video-embeds";

export type NexusMenuAnchor = { left: number; right: number; top: number; bottom: number };

type Props = Readonly<{
  message: LocalMessage;
  author: string;
  own: boolean;
  /** Rooms show who is speaking; in a direct chat that is always clear. */
  room: boolean;
  first: boolean;
  last: boolean;
  fresh: boolean;
  pinned: boolean;
  menuOpen: boolean;
  reply: LocalMessage | null | undefined;
  replyAuthor: string;
  imageUrl: string | undefined;
  reactions: NexusReactionGroup[];
  /** Set while the message is not confirmed; until then nobody else can see it. */
  outgoing?: NexusOutgoing;
  onMenu: (message: LocalMessage, anchor: NexusMenuAnchor) => void;
  onReply: (message: LocalMessage) => void;
  onReact: (message: LocalMessage, emoji: string) => void;
  onOpenMessage: (id: string) => void;
  onOpenImage: (
    message: LocalMessage,
    url: string,
    name: string,
    origin: HTMLButtonElement,
  ) => void;
  onRetry: (outgoing: NexusOutgoing) => void;
  onDiscard: (outgoing: NexusOutgoing) => void;
}>;

const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* Haptics are a bonus. */
  }
};

export const NexusMessageRow = memo(function NexusMessageRow({
  message,
  author,
  own,
  room,
  first,
  last,
  fresh,
  pinned,
  menuOpen,
  reply,
  replyAuthor,
  imageUrl,
  reactions,
  outgoing,
  onMenu,
  onReply,
  onReact,
  onOpenMessage,
  onOpenImage,
  onRetry,
  onDiscard,
}: Props) {
  const stack = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const press = useRef(NEXUS_PRESS_IDLE);
  const timer = useRef(0);
  const swallowClick = useRef(false);
  const system = message.user_id === "system";
  const withdrawn = isWithdrawnMessage(message);
  const quiet = system || withdrawn || !!outgoing;
  const failed = outgoing?.status === "failed";
  const embedsOnly = onlyNexusEmbedLinks(message.content);
  const showBubble = !embedsOnly || !!message.reply_to_id || !!message.attachment_url || withdrawn;
  const big = !message.reply_to_id && !message.attachment_url && isNexusEmojiOnly(message.content);
  const isPicture =
    !!message.attachment_url && message.attachment_type?.startsWith("image/") !== false;
  const time = formatTime(message.created_at);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const openMenu = () => {
    const box = bubble.current?.getBoundingClientRect();
    if (box)
      onMenu(message, { left: box.left, right: box.right, top: box.top, bottom: box.bottom });
  };

  const run = (type: NexusPressEvent["type"], x = 0, y = 0) => {
    const { state, effect } = nexusPress(press.current, { type, x, y });
    press.current = state;
    if (type !== "move" || state.phase !== "pressing") window.clearTimeout(timer.current);
    const node = stack.current;
    if (node) {
      node.style.setProperty("--nx-pull", `${state.pull}px`);
      node.toggleAttribute("data-pulling", state.phase === "pulling");
      node.toggleAttribute("data-armed", state.armed);
      node.toggleAttribute("data-pressing", state.phase === "pressing");
    }
    if (effect === "armed") buzz(8);
    if (effect === "reply") {
      swallowClick.current = true;
      onReply(message);
    }
    if (effect === "menu") {
      swallowClick.current = true;
      buzz(14);
      openMenu();
    }
  };

  const touch = {
    onPointerDown: (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary || quiet) return;
      swallowClick.current = false;
      run("down", event.clientX, event.clientY);
      if (press.current.phase === "pressing")
        timer.current = window.setTimeout(() => run("hold"), NEXUS_HOLD_MS);
    },
    onPointerMove: (event: PointerEvent) => {
      if (press.current.phase !== "idle") run("move", event.clientX, event.clientY);
    },
    onPointerUp: () => press.current.phase !== "idle" && run("up"),
    onPointerCancel: () => press.current.phase !== "idle" && run("cancel"),
    onClickCapture: (event: MouseEvent) => {
      // The finger that opened the menu must not also open an image or link below it.
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event: MouseEvent) => {
      if (quiet) return;
      const selected = window.getSelection();
      const keepsNative =
        (selected && !selected.isCollapsed && bubble.current?.contains(selected.anchorNode)) ||
        (event.target instanceof Element && event.target.closest("a, img"));
      if (press.current.phase === "idle" && keepsNative) return;
      event.preventDefault();
      if (press.current.phase !== "held") openMenu();
    },
  };

  const meta = (
    <>
      {pinned && <Pin aria-label="Angeheftet" />}
      {message.edited_at && <span>Bearbeitet</span>}
      <time dateTime={message.created_at}>{time}</time>
      {outgoing &&
        (failed ? (
          <CircleAlert aria-hidden="true" />
        ) : (
          <Clock role="img" aria-label="Wird gesendet" />
        ))}
    </>
  );

  return (
    <div
      id={`msg-${message.id}`}
      tabIndex={-1}
      className="nx-row"
      data-own={own || undefined}
      data-first={first || undefined}
      data-last={last || undefined}
      data-fresh={fresh || undefined}
      data-system={system || undefined}
      data-active={menuOpen || undefined}
      data-outgoing={outgoing?.status}
      style={{ "--nx-hue": nexusHue(message.user_id) } as React.CSSProperties}
    >
      {room && !own && !system && (
        <span className="nx-avatar nx-avatar-small" aria-hidden="true">
          {last ? initials(author) : null}
        </span>
      )}
      <div ref={stack} className="nx-stack" {...touch}>
        <span className="nx-reply-cue" aria-hidden="true">
          <Reply />
        </span>
        <div ref={bubble} className="nx-bubble-wrap">
          <span className="sr-only">{own ? "Du" : author}: </span>
          {showBubble && (
            <div
              className={big ? "nx-bubble nx-bubble-emoji" : "nx-bubble"}
              data-picture={(isPicture && !message.content) || undefined}
            >
              {room && first && !own && !system && (
                <span className="nx-author" aria-hidden="true">
                  {author}
                </span>
              )}
              {message.reply_to_id && (
                <NexusReplyPreview
                  original={reply}
                  author={replyAuthor}
                  answerCreatedAt={message.created_at}
                  onOpen={onOpenMessage}
                />
              )}
              {withdrawn && <em className="nx-withdrawn">Nachricht zurückgezogen</em>}
              {message.attachment_url &&
                message.attachment_type?.startsWith("image/") === false && (
                  <MessageFile
                    url={outgoing ? undefined : imageUrl}
                    name={message.attachment_name}
                  />
                )}
              {isPicture && (
                <MessageImage
                  url={imageUrl}
                  name={message.attachment_name}
                  onOpen={(url, name, origin) => onOpenImage(message, url, name, origin)}
                />
              )}
              <div className="nx-text">
                {!embedsOnly && message.content && <NexusText content={message.content} />}
                {/* Reserves room on the last line, so the time never covers a word. */}
                <span className="nx-meta nx-meta-space" aria-hidden="true">
                  {meta}
                </span>
              </div>
              <span className="nx-meta">{meta}</span>
            </div>
          )}
          <MessageLinkEmbeds
            content={message.content}
            onOpenImage={(url, name, origin) => onOpenImage(message, url, name, origin)}
          />
          {!showBubble && <span className="nx-meta nx-meta-below">{meta}</span>}
          {!quiet && (
            <button
              type="button"
              className="nx-more"
              aria-label="Weitere Nachrichtenaktionen"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={openMenu}
            >
              <ChevronDown aria-hidden="true" />
            </button>
          )}
        </div>
        {failed && (
          <div className="nx-failed" role="alert">
            <span>Nicht gesendet</span>
            <button type="button" onClick={() => onRetry(outgoing)}>
              Erneut senden
            </button>
            <button type="button" onClick={() => onDiscard(outgoing)}>
              Verwerfen
            </button>
          </div>
        )}
        {reactions.length > 0 && (
          <div className="nx-reactions">
            {reactions.map(({ emoji, count, mine }) => (
              <button
                key={emoji}
                type="button"
                className="nx-reaction"
                aria-pressed={mine}
                aria-label={`${emoji}, ${count} ${count === 1 ? "Reaktion" : "Reaktionen"}`}
                onClick={() => onReact(message, emoji)}
              >
                <span key={count}>{emoji}</span>
                {count > 1 && <b>{count}</b>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
