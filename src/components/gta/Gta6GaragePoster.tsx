import { Download, ImagePlus, Layers3, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { GARAGE_IMAGE_TYPES, localGarageJpeg, readGaragePhotos } from "@/lib/gta6-garage-media";
import {
  renderGaragePoster,
  type GaragePoster,
  type GaragePosterVehicle,
} from "@/lib/gta6-garage-poster";
import "@/gta-garage-poster.css";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium disabled:opacity-50";

function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function Gta6GaragePoster({
  userId,
  vehicles,
}: {
  userId: string;
  vehicles: GaragePosterVehicle[];
}) {
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const [background, setBackground] = useState<Blob>();
  const [backgroundName, setBackgroundName] = useState("");
  const [result, setResult] = useState<GaragePoster & { key: number }>();
  const [busy, setBusy] = useState<"background" | "poster">();
  const [error, setError] = useState("");
  const url = useObjectUrl(result?.image);
  const backgroundUrl = useObjectUrl(background);

  async function selectBackground(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || pending.current) return;
    pending.current = true;
    setBusy("background");
    setError("");
    try {
      setBackground(await localGarageJpeg(file, 1700));
      setBackgroundName(file.name);
      setResult(undefined);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Der Hintergrund konnte nicht geladen werden.",
      );
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  }

  async function assemble() {
    if (!vehicles.length || pending.current) return;
    pending.current = true;
    setBusy("poster");
    setError("");
    try {
      // Paint the busy state before drawing. The motion follows real work, not a fake timer.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const poster = await renderGaragePoster(
        vehicles,
        async (id) => {
          const photos = await readGaragePhotos(userId, id).catch(() => []);
          return photos[0]?.image;
        },
        background,
      );
      setResult({ ...poster, key: Date.now() });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Das Poster konnte nicht erstellt werden.",
      );
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  }

  return (
    <section aria-label="Garagenposter" className="gta-poster-studio">
      <div className="gta-poster-heading">
        <span className="gta-poster-symbol">
          <Layers3 size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="gta-poster-kicker">GTA VI · Poster-Studio</p>
          <h2>Deine Garage. Ein Bild.</h2>
          <p className="gta-poster-hint">
            Alle Fahrzeuge auf einem PNG. Nutzt deine Garagenfotos, sonst eine Silhouette mit Namen.
          </p>
        </div>
      </div>
      <div className="gta-poster-controls">
        <input
          ref={picker}
          type="file"
          accept={GARAGE_IMAGE_TYPES}
          hidden
          onChange={(event) => void selectBackground(event)}
        />
        <button
          type="button"
          className={button + " gta-poster-primary"}
          disabled={!vehicles.length || !!busy}
          onClick={() => void assemble()}
        >
          <Sparkles size={18} aria-hidden="true" />
          {busy === "poster" ? "Poster wird gebaut …" : "Poster erstellen"}
        </button>
        <button
          type="button"
          className={button + " gta-poster-secondary"}
          disabled={!!busy}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={18} aria-hidden="true" /> Eigener Hintergrund
        </button>
        {background && (
          <button
            type="button"
            className={button + " gta-poster-secondary"}
            disabled={!!busy}
            onClick={() => {
              setBackground(undefined);
              setBackgroundName("");
              setResult(undefined);
            }}
          >
            Standardhintergrund
          </button>
        )}
      </div>
      {backgroundUrl && (
        <p className="gta-poster-background">
          <img src={backgroundUrl} alt="" /> <span>Hintergrund: {backgroundName}</span>
        </p>
      )}
      <p role="status" className="gta-poster-hint">
        {busy === "background"
          ? "Hintergrund wird geladen …"
          : busy === "poster"
            ? `Mira setzt ${vehicles.length} Fahrzeuge zusammen …`
            : !vehicles.length
              ? "Lege zuerst ein Fahrzeug an."
              : "Kostenlos und nur auf diesem Gerät. Keine Datei wird hochgeladen."}
      </p>
      {busy === "poster" && (
        <div className="gta-poster-progress" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      )}
      {error && (
        <p role="alert" className="gta-poster-hint">
          {error}
        </p>
      )}
      {url && result && !busy && (
        <figure key={result.key} className="gta-poster-reveal">
          <img src={url} alt={`Garagenposter mit ${result.count} Fahrzeugen`} />
          <figcaption className="gta-poster-caption">
            <span>
              {result.count} {result.count === 1 ? "Fahrzeug" : "Fahrzeuge"}
              {result.fallbackCount ? ` · ${result.fallbackCount} mit Silhouette` : ""}
            </span>
            <a
              className={button + " gta-poster-secondary"}
              href={url}
              download="alo-meine-garage.png"
            >
              <Download size={18} aria-hidden="true" /> PNG speichern
            </a>
          </figcaption>
        </figure>
      )}
    </section>
  );
}
