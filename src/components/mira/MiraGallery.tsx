import { useRef, useState } from "react";
import { Download, MessageCircle, ChevronLeft } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { miraPictures, type MiraPicture } from "@/lib/mira-pictures";
import "./mira-start.css";

/** Every picture Mira made in the saved chats. */
export function MiraGallery({
  onClose,
  onChat,
}: {
  onClose: () => void;
  onChat: (chatId: string) => void;
}) {
  const [pictures] = useState(() => miraPictures());
  const [expired, setExpired] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState<MiraPicture | null>(null);
  const kept = pictures.filter(({ url }) => !expired.has(url));
  // Each closed strip stays wide enough for a finger, so a narrow screen shows fewer.
  const [most] = useState(() => (window.innerWidth < 480 ? 4 : 6));
  const strips = kept.length >= 3 ? Math.min(kept.length, most) : 0;
  const [front, setFront] = useState(0);
  const waiting = useRef(false);
  const gone = (url: string) => setExpired((before) => new Set(before).add(url));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="mira-gallery">
        <DialogTitle>Deine Bilder</DialogTitle>
        <DialogDescription>
          Bilder aus deinen Mira-Chats. Der Anbieter löscht sie nach einigen Tagen; lade herunter,
          was bleiben soll.
        </DialogDescription>
        {shown && !expired.has(shown.url) ? (
          <figure>
            <img src={shown.url} alt={shown.prompt} onError={() => gone(shown.url)} />
            <figcaption>{shown.prompt}</figcaption>
            <div>
              <button type="button" onClick={() => setShown(null)}>
                <ChevronLeft aria-hidden="true" /> Alle Bilder
              </button>
              <button type="button" onClick={() => onChat(shown.chatId)}>
                <MessageCircle aria-hidden="true" /> Zum Chat
              </button>
              <a href={shown.url} target="_blank" rel="noopener noreferrer">
                <Download aria-hidden="true" /> Speichern
              </a>
            </div>
          </figure>
        ) : kept.length ? (
          <>
            {strips > 0 && (
              <ul className="mira-gallery-strips" aria-label="Neueste Bilder">
                {kept.slice(0, strips).map((picture, index) => (
                  <li key={picture.url} data-open={index === front || undefined}>
                    <button
                      type="button"
                      aria-label={`Bild öffnen: ${picture.prompt.slice(0, 120)}`}
                      onPointerEnter={(event) => event.pointerType === "mouse" && setFront(index)}
                      onPointerDown={() => (waiting.current = index !== front)}
                      onFocus={() => setFront(index)}
                      onClick={(event) => {
                        // The first tap on a narrow strip only makes room for it.
                        if (event.detail > 0 && waiting.current) setFront(index);
                        else setShown(picture);
                      }}
                    >
                      <img src={picture.url} alt="" onError={() => gone(picture.url)} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <ul>
              {kept.slice(strips).map((picture) => (
                <li key={picture.url}>
                  <button
                    type="button"
                    aria-label={`Bild öffnen: ${picture.prompt.slice(0, 120)}`}
                    onClick={() => setShown(picture)}
                  >
                    <img
                      src={picture.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => gone(picture.url)}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mira-gallery-empty">
            {pictures.length
              ? "Die Bilder aus deinen Chats sind beim Anbieter abgelaufen."
              : "Noch kein Bild. Tippe in Mira auf „/“ und wähle „Bild erstellen“."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
