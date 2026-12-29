import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ExternalLink,
  FileText,
  FileUp,
  ImageOff,
  ImagePlus,
  Phone,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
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

/** Shapes already known, so a picture that comes back keeps its place from the start. */
const shapes = new Map<string, number>();
const shapeKey = (url: string) => url.split("?")[0];
/** Very tall or very wide pictures are cropped here; the large view shows all of them. */
const clampShape = (ratio: number) => Math.min(1.9, Math.max(0.6, ratio));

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
  const [shape, setShape] = useState(() => (url && shapes.get(shapeKey(url))) || 0);
  const [ready, setReady] = useState(false);
  const label = name?.trim() || "Bild";
  const style = { "--nx-shape": clampShape(shape || 4 / 3) } as React.CSSProperties;
  if (!url) {
    return (
      <div className="nx-image" data-state="loading" style={style}>
        <span className="sr-only">Bild wird geladen…</span>
      </div>
    );
  }
  if (failedUrl === url) {
    return (
      <button
        type="button"
        className="nx-image"
        data-state="failed"
        style={style}
        onClick={() => setFailedUrl(null)}
      >
        <ImageOff aria-hidden="true" />
        <span>Bild nicht verfügbar</span>
        <small>Erneut versuchen</small>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={(event) => onOpen(url, label, event.currentTarget)}
      aria-label={`${label} vergrößern`}
      className="nx-image"
      data-state={ready ? "ready" : "loading"}
      style={style}
    >
      <img
        loading="lazy"
        decoding="async"
        src={url}
        alt={label}
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
          const ratio = naturalHeight ? naturalWidth / naturalHeight : 0;
          if (ratio) {
            shapes.set(shapeKey(url), ratio);
            setShape(ratio);
          }
          setReady(true);
        }}
        onError={() => setFailedUrl(url)}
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
  const [large, setLarge] = useState(false);
  useEffect(() => {
    if (!image) return;
    const dialog = dialogRef.current;
    const origin = image.origin ?? document.activeElement;
    if (!dialog) return;
    setLarge(false);
    if (origin instanceof HTMLElement) {
      const box = origin.getBoundingClientRect();
      dialog.style.setProperty(
        "--nx-origin",
        `${box.left + box.width / 2}px ${box.top + box.height / 2}px`,
      );
    }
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
      className="nx-lightbox"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div
        className="nx-lightbox-stage"
        data-large={large || undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img
          src={image.url}
          alt={image.name}
          decoding="async"
          referrerPolicy="no-referrer"
          onClick={() => setLarge(!large)}
        />
      </div>
      <header>
        <p>{image.name}</p>
        <button
          type="button"
          aria-pressed={large}
          aria-label={large ? "Ganzes Bild zeigen" : "Bild vergrößern"}
          onClick={() => setLarge(!large)}
        >
          {large ? <ZoomOut aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
        </button>
        <a
          href={image.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Bild in neuem Tab öffnen"
        >
          <ExternalLink aria-hidden="true" />
        </a>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Bild schließen">
          <X aria-hidden="true" />
        </button>
      </header>
    </dialog>
  );
}
