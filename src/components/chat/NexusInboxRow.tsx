import type { ReactNode } from "react";
import { BellOff, Star } from "lucide-react";
import { formatTime, initials } from "@/components/chat/types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { nexusHue } from "@/lib/nexus-bubbles";
import { nexusDayKey, nexusDayName } from "@/lib/nexus-conversation-view";
import { nexusUnreadLabel } from "@/lib/nexus-inbox";

function when(value: string) {
  return nexusDayKey(value) === nexusDayKey(new Date().toISOString())
    ? formatTime(value)
    : nexusDayName(value, { short: true });
}

/** One chat in the list. Rooms offer favourite and mute on hold or right-click. */
export function NexusInboxRow({
  id,
  title,
  label,
  preview,
  sender,
  time,
  unread,
  unknown,
  favorite,
  muted,
  avatar,
  tone,
  current,
  onOpen,
  onFavorite,
  onMute,
}: {
  id: string;
  title: string;
  label?: string;
  preview: string;
  sender?: string;
  time?: string;
  unread?: number | null;
  unknown?: "loading" | "failed";
  favorite?: boolean;
  muted?: boolean;
  avatar?: ReactNode;
  tone?: "mira";
  current: boolean;
  onOpen: () => void;
  onFavorite?: () => void;
  onMute?: () => void;
}) {
  const row = (
    <button
      type="button"
      className="nx-chat"
      aria-label={label}
      aria-current={current || undefined}
      onClick={onOpen}
      style={{ "--nx-hue": nexusHue(id) } as React.CSSProperties}
    >
      <span className="nx-avatar" data-tone={tone} aria-hidden="true">
        {avatar ?? initials(title)}
      </span>
      <span className="nx-chat-copy">
        <span>
          <strong>{title}</strong>
          {favorite && <Star aria-label="Favorit" />}
          {muted && <BellOff aria-label="Stumm" />}
          {time && (
            <time dateTime={time} data-unread={!!unread || undefined}>
              {when(time)}
            </time>
          )}
        </span>
        <span>
          <small>
            {sender && <b>{sender}: </b>}
            {preview}
          </small>
          {unknown ? (
            <i
              className="nx-badge-unknown"
              role="img"
              aria-label={
                unknown === "failed"
                  ? "Ungelesen-Status nicht verfügbar"
                  : "Ungelesen-Status wird geladen"
              }
            />
          ) : (
            typeof unread === "number" &&
            unread > 0 && (
              <i
                key={unread}
                className="nx-badge"
                data-muted={muted || undefined}
                role="img"
                aria-label={nexusUnreadLabel(unread).long}
              >
                {nexusUnreadLabel(unread).short}
              </i>
            )
          )}
        </span>
      </span>
    </button>
  );
  if (!onFavorite && !onMute) return row;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent className="nx-context">
        {onFavorite && (
          <ContextMenuItem onSelect={onFavorite}>
            <Star aria-hidden="true" /> {favorite ? "Kein Favorit mehr" : "Als Favorit merken"}
          </ContextMenuItem>
        )}
        {onMute && (
          <ContextMenuItem onSelect={onMute}>
            <BellOff aria-hidden="true" /> {muted ? "Ton einschalten" : "Stummschalten"}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
