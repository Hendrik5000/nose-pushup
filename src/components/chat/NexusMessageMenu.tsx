import { useLayoutEffect, useState, type CSSProperties } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Copy, Flag, Pencil, Pin, PinOff, Reply, Trash2, Undo2 } from "lucide-react";
import { NexusFavoriteButton } from "@/components/chat/NexusMessageFavorites";
import { ContentActions } from "@/components/alo/ContentActions";
import type { NexusMenuAnchor } from "@/components/chat/NexusMessageRow";
import { formatTime, QUICK_EMOJIS } from "@/components/chat/types";
import { plainNexusText } from "@/lib/nexus-text";
import type { LocalMessage } from "@/lib/local-chat";

type Props = Readonly<{
  message: LocalMessage;
  anchor: NexusMenuAnchor;
  own: boolean;
  author: string;
  userId: string;
  chatTitle: string;
  pinned: boolean;
  favoriteReady?: boolean;
  myReactions: string[];
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onPin: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onWithdraw?: () => void;
  onReport?: () => void;
  onRoomTask?: () => void;
}>;

const MARGIN = 12;

/** Appears only on hold, right-click or the keyboard button, right where the message sits. */
export function NexusMessageMenu({
  message,
  anchor,
  own,
  author,
  userId,
  chatTitle,
  pinned,
  favoriteReady = false,
  myReactions,
  canEdit,
  canDelete,
  onClose,
  onReact,
  onReply,
  onCopy,
  onPin,
  onEdit,
  onDelete,
  onWithdraw,
  onReport,
  onRoomTask,
}: Props) {
  // The dialog mounts its portal one pass later, so the element is state, not a ref.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden" });
  const [moved, setMoved] = useState(false);

  useLayoutEffect(() => {
    const node = panel;
    if (!node) return;
    const fit = () => {
      const { innerWidth: width, innerHeight: height } = window;
      const reactions = node.querySelector<HTMLElement>(".nx-menu-reactions")?.offsetHeight ?? 0;
      // The preview lands exactly on the original; only a lack of space moves it.
      const wanted = anchor.top - reactions - 8;
      const top = Math.max(MARGIN, Math.min(wanted, height - node.offsetHeight - MARGIN));
      const side: CSSProperties = own
        ? { right: Math.max(MARGIN, width - anchor.right) }
        : { left: Math.max(MARGIN, Math.min(anchor.left, width - node.offsetWidth - MARGIN)) };
      setMoved(Math.abs(wanted - top) > 4);
      setPlace({
        top,
        ...side,
        ...({ "--nx-from": `${Math.round(wanted - top)}px` } as CSSProperties),
      });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [anchor, own, panel]);

  const act = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="nx-menu-backdrop" />
        <Dialog.Content
          ref={setPanel}
          className="nx-menu"
          data-own={own || undefined}
          data-moved={moved || undefined}
          style={place}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            panel?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // A reply moves on to the text field; everything else returns to the message.
            if (document.activeElement instanceof HTMLTextAreaElement) return;
            document
              .getElementById(`msg-${message.id}`)
              ?.querySelector<HTMLElement>(".nx-more")
              ?.focus({ preventScroll: true });
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <Dialog.Title className="sr-only">Nachricht von {author}</Dialog.Title>
          <div className="nx-menu-reactions" role="group" aria-label="Reagieren">
            {QUICK_EMOJIS.map((emoji, index) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Mit ${emoji} reagieren`}
                aria-pressed={myReactions.includes(emoji)}
                style={{ "--nx-i": index } as CSSProperties}
                onClick={act(() => onReact(emoji))}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="nx-menu-preview" aria-hidden="true">
            <p>{plainNexusText(message.content) || message.attachment_name || "Anhang"}</p>
            <small>{formatTime(message.created_at)}</small>
          </div>
          <div className="nx-menu-list">
            <button type="button" onClick={act(onReply)}>
              Antworten <Reply aria-hidden="true" />
            </button>
            {message.content && (
              <button type="button" onClick={act(onCopy)}>
                Kopieren <Copy aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={act(onPin)}>
              {pinned ? "Lösen" : "Anheften"}
              {pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
            </button>
            {onRoomTask && (
              <button type="button" onClick={act(onRoomTask)}>
                Als Raumaufgabe vorschlagen
              </button>
            )}
            {favoriteReady && (
              <NexusFavoriteButton userId={userId} message={message} onClose={onClose} />
            )}
            {canEdit && (
              <button type="button" onClick={act(onEdit)}>
                Bearbeiten <Pencil aria-hidden="true" />
              </button>
            )}
            <div className="nx-menu-share">
              <ContentActions
                userId={userId}
                text={message.content}
                title={`Nachricht aus ${chatTitle}`}
                source="Nexus"
                withIcon
              />
            </div>
            {onReport && (
              <button type="button" onClick={act(onReport)}>
                Melden <Flag aria-hidden="true" />
              </button>
            )}
            {onWithdraw && (
              <button type="button" onClick={act(onWithdraw)}>
                Zurückziehen <Undo2 aria-hidden="true" />
              </button>
            )}
            {canDelete && (
              <button type="button" className="nx-menu-danger" onClick={act(onDelete)}>
                Löschen <Trash2 aria-hidden="true" />
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
