import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  addGaragePhoto,
  GARAGE_IMAGE_TYPES,
  GARAGE_PHOTO_LIMIT,
  localGarageJpeg,
  readGaragePhotos,
  removeGaragePhoto,
  type GaragePhoto,
} from "@/lib/gta6-garage-media";

function Photo({ row, label }: { row: GaragePhoto; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(row.image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [row.image]);
  return url ? (
    <img
      src={url}
      alt={label}
      loading="lazy"
      className="aspect-video w-full rounded-xl object-cover"
    />
  ) : null;
}

type Props = {
  userId: string;
  vehicleId: string;
  name: string;
  removing: boolean;
  onBusy: (busy: boolean) => void;
};

export function Gta6GaragePhotoShelf({ userId, vehicleId, name, removing, onBusy }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  const [photos, setPhotos] = useState<GaragePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    mounted.current = true;
    void readGaragePhotos(userId, vehicleId)
      .then(
        (stored) => {
          if (current) setPhotos(stored);
        },
        () => {
          if (current) setError("Die gespeicherten Fotos sind gerade nicht verfügbar.");
        },
      )
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
      mounted.current = false;
    };
  }, [userId, vehicleId]);
  async function apply(task: () => Promise<GaragePhoto[] | undefined>) {
    if (pending.current || removing) return;
    pending.current = true;
    onBusy(true);
    setBusy(true);
    setError("");
    try {
      const updated = await task();
      if (updated && mounted.current) setPhotos(updated);
    } catch (reason) {
      if (mounted.current)
        setError(
          reason instanceof Error ? reason.message : "Das Foto konnte nicht geändert werden.",
        );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
      onBusy(false);
    }
  }
  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    void apply(async () => {
      const image = await localGarageJpeg(file);
      if (!mounted.current) return;
      return addGaragePhoto(userId, vehicleId, { id: crypto.randomUUID(), image });
    });
  }
  const actionClass =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-muted disabled:opacity-50";
  const disabled = busy || loading || removing || photos.length >= GARAGE_PHOTO_LIMIT;
  return (
    <section
      aria-label={`Fotos von ${name}`}
      className="mt-4 rounded-2xl border border-border bg-background/45 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Fahrzeugfotos</h4>
        <span className="text-xs tabular-nums text-muted-foreground">
          {photos.length}/{GARAGE_PHOTO_LIMIT}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Nur auf diesem Gerät. Das erste Foto erscheint im Garagenposter.
      </p>
      {photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          {photos.map((photo, index) => {
            const label = `Foto ${index + 1} von ${name}`;
            return (
              <li key={photo.id} className="min-w-0">
                <Photo row={photo} label={label} />
                <button
                  type="button"
                  className={actionClass + " mt-1"}
                  aria-label={`${label} entfernen`}
                  disabled={busy || removing}
                  onClick={() => void apply(() => removeGaragePhoto(userId, vehicleId, photo.id))}
                >
                  <Trash2 size={16} aria-hidden="true" /> Entfernen
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <input ref={picker} type="file" accept={GARAGE_IMAGE_TYPES} hidden onChange={select} />
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={select}
        />
        <button
          type="button"
          className={actionClass}
          disabled={disabled}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={18} aria-hidden="true" /> Aus Fotobibliothek
        </button>
        <button
          type="button"
          className={actionClass}
          disabled={disabled}
          onClick={() => camera.current?.click()}
        >
          <Camera size={18} aria-hidden="true" /> Foto aufnehmen
        </button>
      </div>
      {(loading || busy) && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {loading ? "Fotos werden geladen …" : "Foto wird verarbeitet …"}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
