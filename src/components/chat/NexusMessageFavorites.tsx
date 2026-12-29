import { useEffect, useState, useSyncExternalStore } from "react";
import { Star } from "lucide-react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  favoriteForMessage,
  favoritesForTarget,
  visibleFavoriteMessages,
  readNexusFavorites,
  setNexusFavorite,
  removeUnavailableNexusFavorites,
  NEXUS_FAVORITES_CHANGED,
  type FavoriteTarget,
  type NexusMessageFavorite,
} from "@/lib/nexus-message-favorites";
import { plainNexusText } from "@/lib/nexus-text";
import type { LocalMessage } from "@/lib/local-chat";

function useFavorites(owner: string, epoch: number) {
  const [rows, setRows] = useState<NexusMessageFavorite[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const refresh = () => {
      try {
        setRows(readNexusFavorites(owner, epoch));
        setReady(true);
      } catch (e) {
        setRows([]);
        setReady(false);
        setMessage(e instanceof Error ? e.message : "Favoriten nicht verfügbar.");
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener(NEXUS_FAVORITES_CHANGED, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NEXUS_FAVORITES_CHANGED, refresh);
    };
  }, [owner, epoch]);
  const act = (fn: () => NexusMessageFavorite[]) => {
    try {
      setRows(fn());
      setMessage("");
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Nicht gespeichert.");
      return false;
    }
  };
  return { rows, ready, message, act };
}
export function NexusFavoriteButton({
  userId,
  message,
  onClose,
}: {
  userId: string;
  message: LocalMessage;
  onClose: () => void;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== userId || !favoriteForMessage(message)) return null;
  return (
    <FavoriteButton
      key={userId + ":" + epoch + ":" + message.id}
      userId={userId}
      epoch={epoch}
      message={message}
      onClose={onClose}
    />
  );
}
function FavoriteButton({
  userId,
  epoch,
  message,
  onClose,
}: {
  userId: string;
  epoch: number;
  message: LocalMessage;
  onClose: () => void;
}) {
  const { rows, ready, message: status, act } = useFavorites(userId, epoch);
  const ref = favoriteForMessage(message);
  if (!ref) return null;
  const marked = favoritesForTarget(rows, ref).some((row) => row.messageId === ref.messageId);
  return (
    <>
      <button
        type="button"
        aria-pressed={marked}
        disabled={!ready}
        onClick={() => {
          if (act(() => setNexusFavorite(userId, epoch, ref, !marked))) onClose();
        }}
      >
        {marked ? "Aus Favoriten entfernen" : "Als Favorit merken"}
        <Star aria-hidden="true" fill={marked ? "currentColor" : "none"} />
      </button>
      {status && (
        <p role="alert" className="px-3 text-xs">
          {status}
        </p>
      )}
    </>
  );
}
type PanelProps = {
  userId: string;
  target: FavoriteTarget;
  messages: readonly LocalMessage[];
  complete: boolean;
  loadingOlder: boolean;
  canLoadOlder: boolean;
  onLoadOlder: () => void;
  onJump: (id: string) => void;
};
export function NexusFavoritesPanel(props: PanelProps) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.userId) return null;
  return (
    <FavoritesPanelBody
      key={props.userId + ":" + epoch + ":" + props.target.kind + ":" + props.target.id}
      {...props}
      epoch={epoch}
    />
  );
}
function FavoritesPanelBody({
  userId,
  epoch,
  target,
  messages,
  complete,
  loadingOlder,
  canLoadOlder,
  onLoadOlder,
  onJump,
}: PanelProps & { epoch: number }) {
  const { rows, ready, message, act } = useFavorites(userId, epoch);
  const refs = favoritesForTarget(rows, target);
  const loaded = visibleFavoriteMessages(rows, target, messages);
  const missing = refs.length - loaded.length;
  const [confirmClear, setConfirmClear] = useState(false);
  return (
    <details className="rounded-xl border border-border px-3 py-2">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
        Nachrichtenfavoriten · {ready ? refs.length : "–"}
      </summary>
      <div className="min-w-0 space-y-2">
        <p className="text-xs text-muted-foreground">
          Persönlich auf diesem Gerät. Nur Nachrichten, die du im geöffneten Chat tatsächlich sehen
          darfst.
        </p>
        {!refs.length && ready && (
          <p className="text-xs text-muted-foreground">
            Noch keine Favoriten. Halte eine Nachricht gedrückt oder öffne ihr Menü.
          </p>
        )}
        <ul className="space-y-2">
          {loaded.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <button
                type="button"
                className="min-w-0 flex-1 text-left text-sm"
                onClick={() => onJump(item.id)}
              >
                <span className="block truncate">
                  {plainNexusText(item.content) || item.attachment_name || "Anhang"}
                </span>
                <small className="text-muted-foreground">
                  {new Date(item.created_at).toLocaleString("de-DE")}
                </small>
              </button>
              <button
                type="button"
                className="shrink-0 rounded-full border p-2"
                aria-label="Nachricht aus Favoriten entfernen"
                disabled={!ready}
                onClick={() =>
                  act(() =>
                    setNexusFavorite(userId, epoch, { ...target, messageId: item.id }, false),
                  )
                }
              >
                <Star aria-hidden="true" fill="currentColor" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        {missing > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              {missing} {complete ? "nicht mehr im Verlauf verfügbar" : "noch nicht geladene"}{" "}
              Favoriten.
            </p>
            {!complete && canLoadOlder && (
              <button
                type="button"
                disabled={loadingOlder}
                onClick={onLoadOlder}
                className="min-h-11 rounded-xl border px-3 text-xs"
              >
                {loadingOlder ? "Lädt …" : "Ältere Nachrichten laden"}
              </button>
            )}
            {complete &&
              (confirmClear ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3 text-xs"
                    onClick={() => {
                      if (
                        act(() =>
                          removeUnavailableNexusFavorites(
                            userId,
                            epoch,
                            target,
                            messages,
                            complete,
                          ),
                        )
                      )
                        setConfirmClear(false);
                    }}
                  >
                    Favoriten entfernen bestätigen
                  </button>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3 text-xs"
                    onClick={() => setConfirmClear(false)}
                  >
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border px-3 text-xs"
                  onClick={() => setConfirmClear(true)}
                >
                  Nicht verfügbare Favoriten entfernen …
                </button>
              ))}
          </div>
        )}
        {message && (
          <p role="alert" className="text-xs">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
