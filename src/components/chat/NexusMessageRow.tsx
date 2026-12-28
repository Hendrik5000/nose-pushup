import { memo, useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { ChevronDown, Pin, Reply } from "lucide-react";
import { MessageLinkEmbeds } from "@/components/chat/MessageLinkEmbeds";
import { MessageImage } from "@/components/chat/NexusFriendFeatures";
import { NexusReplyPreview } from "@/components/chat/NexusReplyPreview";
import { formatTime, initials } from "@/components/chat/types";
import type { LocalMessage } from "@/lib/local-chat";
import { isNexusEmojiOnly, nexusHue, type NexusReactionGroup } from "@/lib/nexus-bubbles";
import {
  NEXUS_HOLD_MS,
  NEXUS_PRESS_IDLE,
  nexusPress,
  type NexusPressEvent,
} from "@/lib/nexus-press";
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
  onMenu,
  onReply,
  onReact,
  onOpenMessage,
  onOpenImage,
}: Props) {
  const stack = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const press = useRef(NEXUS_PRESS_IDLE);
  const timer = useRef(0);
  const swallowClick = useRef(false);
  const system = message.user_id === "system";
  const embedsOnly = onlyNexusEmbedLinks(message.content);
  const showBubble = !embedsOnly || !!message.reply_to_id || !!message.attachment_url;
  const big = !message.reply_to_id && !message.attachment_url && isNexusEmojiOnly(message.content);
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
      if (event.pointerType === "mouse" || !event.isPrimary || system) return;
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
      if (system) return;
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
            <div className={big ? "nx-bubble nx-bubble-emoji" : "nx-bubble"}>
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
              {message.attachment_url && (
                <MessageImage
                  url={imageUrl}
                  name={message.attachment_name}
                  onOpen={(url, name, origin) => onOpenImage(message, url, name, origin)}
                />
              )}
              <div className="nx-text">
                {!embedsOnly && message.content}
                {/* Reserves room on the last line, so the time never covers a word. */}
                <span className="nx-meta nx-meta-space" aria-hidden="true">
                  {meta}
                </span>
              </div>
              <span className="nx-meta">{meta}</span>
            </div>
          )}
          <MessageLinkEmbeds content={message.content} />
          {!showBubble && <span className="nx-meta nx-meta-below">{meta}</span>}
          {!system && (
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
