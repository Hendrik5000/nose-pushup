import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import {
  Bell,
  BellOff,
  Download,
  HardDrive,
  House,
  Search,
  Star,
  X,
  type LucideIcon,
} from "lucide-react";
import { initials } from "@/components/chat/types";
import { nexusHue } from "@/lib/nexus-bubbles";

type RoomActions = {
  favorite: boolean;
  muted: boolean;
  onFavorite: () => void;
  onMute: () => void;
};

/** Everything about a chat in one place, opened by tapping its name. */
export function NexusChatInfo({
  open,
  onOpenChange,
  id,
  title,
  kindLabel,
  storage,
  draftStatus,
  messageCount,
  room,
  mediaReady,
  onSearch,
  onMedia,
  onExport,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string;
  title: string;
  kindLabel: string;
  storage: string;
  draftStatus: string;
  messageCount: number;
  room?: RoomActions;
  mediaReady: boolean;
  onSearch: () => void;
  onMedia: () => void;
  onExport: () => void;
  children?: ReactNode;
}) {
  const leave = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="nx-sheet-backdrop" />
        <Dialog.Content className="nx-sheet" aria-describedby={undefined}>
          <Dialog.Close className="nx-icon nx-sheet-close" aria-label="Chat-Info schließen">
            <X aria-hidden="true" />
          </Dialog.Close>
          <div className="nx-sheet-head">
            <span
              className="nx-avatar nx-avatar-large"
              aria-hidden="true"
              style={{ "--nx-hue": nexusHue(id) } as React.CSSProperties}
            >
              {initials(title)}
            </span>
            <Dialog.Title>{title}</Dialog.Title>
            <p>{kindLabel}</p>
          </div>
          <div className="nx-sheet-tiles">
            <Action label="Suche" Icon={Search} onClick={leave(onSearch)} />
            <Action
              label="Medien"
              name="Nexus Cleaner: Medien & Speicher"
              Icon={HardDrive}
              disabled={!mediaReady}
              onClick={leave(onMedia)}
            />
            {room && (
              <>
                <Action
                  label="Favorit"
                  Icon={Star}
                  pressed={room.favorite}
                  onClick={room.onFavorite}
                />
                <Action
                  label="Stumm"
                  Icon={room.muted ? BellOff : Bell}
                  pressed={room.muted}
                  onClick={room.onMute}
                />
              </>
            )}
          </div>
          <div className="nx-sheet-list">
            {children}
            <button type="button" onClick={leave(onExport)}>
              <Download aria-hidden="true" /> Chat exportieren
            </button>
            <Link to="/" aria-label="Zur Alo-Startseite">
              <House aria-hidden="true" /> Startseite
            </Link>
          </div>
          <dl className="nx-sheet-facts" aria-label="Speicher- und Synchronisierungsstatus">
            <div>
              <dt>Gespeichert</dt>
              <dd>{storage}</dd>
            </div>
            <div>
              <dt>Entwurf</dt>
              <dd>{draftStatus}</dd>
            </div>
            <div>
              <dt>Geladene Nachrichten</dt>
              <dd>{messageCount}</dd>
            </div>
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Action({
  Icon,
  label,
  name,
  onClick,
  pressed,
  disabled,
}: {
  Icon: LucideIcon;
  label: string;
  /** Longer accessible name where the short label alone is not enough. */
  name?: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
      {label}
    </button>
  );
}
