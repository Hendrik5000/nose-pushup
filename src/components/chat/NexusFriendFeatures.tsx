import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileText, FileUp, ImagePlus, Phone, Video, X } from "lucide-react";
import { initials } from "@/components/chat/types";
import { useCalls } from "@/components/calls/CallProvider";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { nexusHue } from "@/lib/nexus-bubbles";
import { openCloudDm } from "@/lib/nexus-cloud";
import { CHAT_IMAGE_TYPES } from "@/lib/nexus-images";

/** Friends-only list to start a cloud direct message. Strangers cannot be messaged. */
export function FriendDmPicker({
  userId,
  onOpen,
}: {
  userId: string;
  onOpen: (conversationId: string) => void;
}) {
  const [friends, setFriends] = useState<FriendEntry[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadFriendEntries(userId)
      .then((list) => active && setFriends(list))
      .catch(() => active && setFriends([]));
    return () => {
      active = false;
    };
  }, [userId]);

  const open = async (friend: FriendEntry) => {
    setBusy(friend.id);
    setError(null);
    try {
      onOpen(await openCloudDm(friend.id));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Die Direktnachricht konnte nicht geöffnet werden.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="nx-friends" aria-labelledby="nexus-friends-title">
      <h3 id="nexus-friends-title">Mit Freund schreiben</h3>
      {friends === null && <p role="status">Freunde werden geladen…</p>}
      {friends !== null && friends.length === 0 && (
        <p>
          Direktnachrichten gibt es nur mit Freunden.{" "}
          <Link to="/profile" hash="profile-training">
            Freund per Code hinzufügen
          </Link>
        </p>
      )}
      <ul>
        {friends?.map((friend) => (
          <li key={friend.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void open(friend)}
              aria-label={`Direktnachricht an ${friend.displayName}`}
            >
              <span
                className="nx-avatar"
                aria-hidden="true"
                style={{ "--nx-hue": nexusHue(friend.id) } as React.CSSProperties}
              >
                {friend.avatarUrl ? (
                  <img loading="lazy" decoding="async" src={friend.avatarUrl} alt="" />
                ) : (
                  initials(friend.displayName)
                )}
              </span>
              <span className="truncate">{friend.displayName}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

/** Image attach button. In local mode it stays visible but disabled, with an explanation. */
export function AttachImageButton({
  enabled,
  busy,
  onPick,
}: {
  enabled: boolean;
  busy: boolean;
  onPick: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={CHAT_IMAGE_TYPES.join(",")}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onPick(file);
        }}
      />
      <button
        type="button"
        disabled={!enabled || busy}
        onClick={() => input.current?.click()}
        aria-label="Bild senden"
        title={
          enabled
            ? "Bild senden (JPEG, PNG, WebP oder GIF, bis 5 MB)"
            : "Bilder gibt es nur im verbundenen Chat mit Freunden und in Räumen."
        }
        className="nx-tile"
      >
        <span className="nx-tile-icon" data-tone="image">
          <ImagePlus aria-hidden="true" />
        </span>
        {busy ? "Lädt …" : "Bild"}
      </button>
    </>
  );
}

/** PDF and text files. Only rendered once the database accepts them. */
export function AttachFileButton({
  busy,
  onPick,
}: {
  busy: boolean;
  onPick: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onPick(file);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label="Datei senden"
        title="PDF oder Textdatei, bis 5 MB"
        className="nx-tile"
      >
        <span className="nx-tile-icon" data-tone="image">
          <FileUp aria-hidden="true" />
        </span>
        Datei
      </button>
    </>
  );
}

/** Opens in its own tab on the storage address, never inside Alo. */
export function MessageFile({
  url,
  name,
}: {
  url: string | undefined;
  name: string | null | undefined;
}) {
  const label = name?.trim() || "Datei";
  if (!url)
    return (
      <span className="nx-file">
        <FileText aria-hidden="true" /> {label}
      </span>
    );
  return (
    <a className="nx-file" href={url} target="_blank" rel="noopener noreferrer">
      <FileText aria-hidden="true" /> <span>{label}</span>
      <span className="sr-only"> öffnen</span>
    </a>
  );
}

/** Audio and video call buttons for a friend DM. */
export function CallButtons({
  peer,
  conversationId,
}: {
  peer: { id: string; name: string } | null;
  conversationId: string;
}) {
  const calls = useCalls();
  if (!peer) return null;
  if (!calls.supported) return null;
  return (
    <>
      <button
        type="button"
        disabled={calls.inCall}
        aria-label={`${peer.name} anrufen`}
        title="Sprachanruf"
        data-social-call="audio"
        onClick={() =>
          void calls.startCall(
            { id: peer.id, name: peer.name, avatarUrl: null },
            "audio",
            conversationId,
          )
        }
        className="nx-icon"
      >
        <Phone aria-hidden="true" />
      </button>
      <button
        type="button"
        disabled={calls.inCall}
        aria-label={`Videoanruf mit ${peer.name}`}
        title="Videoanruf"
        data-social-call="video"
        onClick={() =>
          void calls.startCall(
            { id: peer.id, name: peer.name, avatarUrl: null },
            "video",
            conversationId,
          )
        }
        className="nx-icon"
      >
        <Video aria-hidden="true" />
      </button>
    </>
  );
}

const messageImageFrame =
  "nx-image flex aspect-[4/3] w-64 max-w-full items-center justify-center overflow-hidden";

export function MessageImage({
  url,
  name,
  onOpen,
}: {
  url: string | undefined;
  name: string | null | undefined;
  onOpen: (url: string, name: string, origin: HTMLButtonElement) => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const label = name?.trim() || "Bild";
  if (!url || failedUrl === url) {
    return (
      <div className={`${messageImageFrame} text-xs opacity-70`}>
        {failedUrl === url && url ? "Bild nicht verfügbar" : "Bild wird geladen…"}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={(event) => onOpen(url, label, event.currentTarget)}
      aria-label={`${label} vergrößern`}
      className={messageImageFrame}
    >
      <img
        loading="lazy"
        decoding="async"
        src={url}
        alt={label}
        onError={() => setFailedUrl(url)}
        className="h-full w-full object-contain"
      />
    </button>
  );
}

export function ImageLightbox({
  image,
  onClose,
}: {
  image: { url: string; name: string; origin?: HTMLButtonElement | null } | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!image) return;
    const dialog = dialogRef.current;
    const origin = image.origin ?? document.activeElement;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (origin instanceof HTMLElement && origin.isConnected)
        origin.focus({ preventScroll: true });
    };
  }, [image]);
  if (!image) return null;
  return (
    <dialog
      ref={dialogRef}
      aria-label={image.name}
      data-no-module-swipe
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-4 text-white backdrop:bg-black/90"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Bild schließen"
        className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white focus-visible:outline focus-visible:outline-2"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
      <img
        src={image.url}
        alt={image.name}
        decoding="async"
        className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
      />
    </dialog>
  );
}
