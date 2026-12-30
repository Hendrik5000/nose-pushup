import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
export function MiraVision({
  close,
  attach,
  canAttach,
}: {
  close: () => void;
  attach: (file: File) => void;
  canAttach: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const stop = () => {
      request.current++;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      if (video.current) video.current.srcObject = null;
    };
    const hide = () => {
      if (document.hidden) {
        stop();
        setRunning(false);
        setBusy(false);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, []);
  async function start() {
    const preview = video.current;
    if (!preview || busy || running || document.hidden) return;
    const token = ++request.current;
    const current = () =>
      token === request.current && preview === video.current && !document.hidden;
    setBusy(true);
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!current()) {
        feed.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = feed;
      preview.srcObject = feed;
      await preview.play();
      if (current() && stream.current === feed) {
        setRunning(true);
        setStatus("");
      }
    } catch {
      if (!current()) return;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      preview.srcObject = null;
      setRunning(false);
      setStatus("Kamera nicht verfügbar. Prüfe die Freigabe oder nutze Foto aufnehmen.");
    } finally {
      if (token === request.current) setBusy(false);
    }
  }
  function capture() {
    const v = video.current;
    const feed = stream.current;
    const token = request.current;
    if (!canAttach || !v?.videoWidth || !feed?.active) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1440 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = v.videoWidth * scale;
    canvas.height = v.videoHeight * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setStatus("Foto konnte nicht erstellt werden.");
      return;
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    setBusy(true);
    canvas.toBlob(
      (blob) => {
        if (
          token !== request.current ||
          v !== video.current ||
          stream.current !== feed ||
          !feed.active
        )
          return;
        setBusy(false);
        if (!blob) {
          setStatus("Bitte erneut aufnehmen.");
          return;
        }
        attach(new File([blob], "vision.jpg", { type: "image/jpeg" }));
        close();
      },
      "image/jpeg",
      0.85,
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="alo-activities max-h-[90dvh] overflow-y-auto"
      >
        <DialogTitle>Mira Vision</DialogTitle>
        <p>
          Livebild nur auf diesem Gerät.{" "}
          {canAttach
            ? "Hänge ein Foto an und sende es mit deiner Frage an Gemini."
            : "Für Fotoanhänge wähle zuerst Google Gemini im Chat."}
        </p>
        <video ref={video} playsInline muted className="w-full max-h-[40dvh] rounded-xl bg-black" />
        <p role="status">{status}</p>
        <button
          type="button"
          disabled={busy || (running && !canAttach)}
          onClick={running ? capture : start}
        >
          {running ? "Foto anhängen" : "Kamera starten"}
        </button>
        <DialogClose>Schließen</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
