import { readNeonhainPhoto } from "@/lib/neonhain-photo-export";
import { useEffect, useState, type RefObject } from "react";

type Props = { frame: RefObject<HTMLIFrameElement | null> };

export function NeonhainPhotoExport({ frame }: Props) {
  const [image, setImage] = useState<Uint8Array | null>(null);
  useEffect(() => {
    function receive(event: MessageEvent) {
      const photo = readNeonhainPhoto(event, frame.current?.contentWindow ?? null);
      if (photo) setImage(photo);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [frame]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!image) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(new Blob([Uint8Array.from(image)], { type: "image/png" }));
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  if (!image || !previewUrl) return null;

  function download() {
    if (!previewUrl) return;
    const anchor = document.createElement("a");
    anchor.href = previewUrl;
    anchor.download = "neonhain-foto.png";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => setImage(null), 300);
  }

  return (
    <section
      className="fixed inset-x-3 bottom-4 z-[80] mx-auto max-w-sm rounded-2xl bg-black p-4 text-white shadow-xl"
      aria-label="Neonhain-Foto speichern"
    >
      <img
        src={previewUrl}
        alt="Vorschau des ausgewählten Neonhain-Fotos"
        className="mx-auto mb-2 max-h-32 max-w-full rounded-lg object-contain"
      />
      <p className="text-sm">Dein Foto bleibt auf diesem Gerät.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-full bg-white px-4 py-2 text-sm text-black"
          onClick={download}
        >
          PNG herunterladen
        </button>
        <button
          type="button"
          className="rounded-full px-4 py-2 text-sm"
          onClick={() => setImage(null)}
        >
          Abbrechen
        </button>
      </div>
    </section>
  );
}
