import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  addGaragePhoto,
  GARAGE_IMAGE_TYPES,
  GARAGE_PHOTO_LIMIT,
  localGarageJpeg,
  moveGaragePhoto,
  readGaragePhotos,
  removeGaragePhoto,
  type GaragePhoto,
} from "@/lib/gta6-garage-media";

function Photo({
  row,
  label,
  contain = false,
}: {
  row: GaragePhoto;
  label: string;
  contain?: boolean;
}) {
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
      className={`aspect-video w-full rounded-xl ${contain ? "object-contain" : "object-cover"}`}
    />
  ) : null;
}

type Props = {
  userId: string;
  vehicleId: string;
  name: string;
  removing: boolean;
  onBusy: (busy: boolean) => void;
  /** Zeichnung, solange es noch kein eigenes Foto gibt. */
  fallback?: ReactNode;
};

export function Gta6GaragePhotoShelf({
  userId,
  vehicleId,
  name,
  removing,
  onBusy,
  fallback,
}: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  const [photos, setPhotos] = useState<GaragePhoto[]>([]);
  const [preview, setPreview] = useState<GaragePhoto | null>(null);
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
      setPreview({ id: crypto.randomUUID(), image });
      return undefined;
    });
  }
  function savePreview() {
    if (!preview || loading || removing || photos.length >= GARAGE_PHOTO_LIMIT) return;
    const selected = preview;
    void apply(async () => {
      const updated = await addGaragePhoto(userId, vehicleId, selected);
      if (!updated.some((row) => row.id === selected.id)) {
        if (mounted.current) setPhotos(updated);
        throw new Error("Alle Fotoplätze sind belegt. Entferne zuerst ein Foto.");
      }
      if (mounted.current) setPreview(null);
      return updated;
    });
  }
  const actionClass =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-muted disabled:opacity-50";
  const disabled = busy || loading || removing || photos.length >= GARAGE_PHOTO_LIMIT || !!preview;
  return (
    <section aria-label={`Fotos von ${name}`} className="mt-3 min-w-0">
      {!photos[0] && !loading && fallback}
      {photos[0] && (
        <div className="mb-2 max-h-36 overflow-hidden rounded-xl sm:max-h-48">
          <Photo key={photos[0].id} row={photos[0]} label={`Titelbild von ${name}`} />
        </div>
      )}
      {preview && (
        <section aria-label="Fotovorschau" className="mb-2 space-y-2 rounded-xl bg-muted/40 p-3">
          <p className="text-sm font-medium">Noch nicht gespeichert</p>
          <Photo key={preview.id} row={preview} label={`Vorschau für ${name}`} contain />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || removing || photos.length >= GARAGE_PHOTO_LIMIT}
              onClick={savePreview}
              className="min-h-11 rounded-full bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
            >
              Foto übernehmen
            </button>
            <button
              type="button"
              disabled={busy || removing}
              onClick={() => {
                setPreview(null);
                setError("");
              }}
              className="min-h-11 rounded-full px-4 text-sm hover:bg-muted disabled:opacity-50"
            >
              Verwerfen
            </button>
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <details className="min-w-0">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-muted">
            <ImagePlus size={18} aria-hidden="true" /> Foto hinzufügen
          </summary>
          <div className="flex flex-wrap gap-2 py-1">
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
            <p className="w-full text-xs text-muted-foreground">
              {photos.length >= GARAGE_PHOTO_LIMIT
                ? "Alle Fotoplätze sind belegt. Entferne zuerst ein Foto."
                : "Fotos bleiben auf diesem Gerät."}
            </p>
          </div>
        </details>
        {photos.length > 0 && (
          <details className="min-w-0">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted">
              Fotos · {photos.length}/{GARAGE_PHOTO_LIMIT}
            </summary>
            <p className="my-2 text-xs text-muted-foreground">
              Position 1 ist das Titelbild für die Garage und das nächste Poster.
            </p>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {photos.map((photo, index) => {
                const label = `Foto ${index + 1} von ${name}`;
                return (
                  <li key={photo.id} className="min-w-0">
                    <Photo row={photo} label={label} />
                    <label className="mt-1 block space-y-1 text-xs text-muted-foreground">
                      <span>{index === 0 ? "Titelbild" : `Position ${index + 1}`}</span>
                      <select
                        aria-label={`Position von ${label}`}
                        value={index}
                        disabled={busy || removing || photos.length < 2}
                        onChange={(event) => {
                          const position = Number(event.target.value);
                          void apply(() => moveGaragePhoto(userId, vehicleId, photo.id, position));
                        }}
                        className="block min-h-11 w-full rounded-xl bg-muted px-2 text-sm text-foreground"
                      >
                        {photos.map((_, position) => (
                          <option key={position} value={position}>
                            {position === 0 ? "1 · Titelbild" : position + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className={actionClass + " mt-1"}
                      aria-label={`${label} entfernen`}
                      disabled={busy || removing}
                      onClick={() =>
                        void apply(() => removeGaragePhoto(userId, vehicleId, photo.id))
                      }
                    >
                      <Trash2 size={16} aria-hidden="true" /> Entfernen
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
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
