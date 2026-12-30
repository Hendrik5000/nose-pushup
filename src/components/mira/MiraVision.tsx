import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
export function MiraVision({ close, attach }: { close: () => void; attach: (file: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const stop = () => {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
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
    if (!preview || busy) return;
    setBusy(true);
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (preview !== video.current || document.hidden) {
        feed.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = feed;
      preview.srcObject = feed;
      await preview.play();
      if (stream.current === feed) setRunning(true);
      setStatus("");
    } catch {
      stream.current?.getTracks().forEach((t) => t.stop());
      setStatus("Kamera nicht verfügbar. Prüfe die Freigabe oder nutze Foto aufnehmen.");
    } finally {
      setBusy(false);
    }
  }
  function capture() {
    const v = video.current;
    if (!v?.videoWidth || !stream.current?.active) return;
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
        if (v !== video.current || !stream.current?.active) return;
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
          Livebild nur auf diesem Gerät. Hänge ein Foto an, stelle deine Frage und sende beides
          bewusst an Gemini.
        </p>
        <video ref={video} playsInline muted className="w-full max-h-[40dvh] rounded-xl bg-black" />
        <p role="status">{status}</p>
        <button type="button" disabled={busy} onClick={running ? capture : start}>
          {running ? "Foto anhängen" : "Kamera starten"}
        </button>
        <DialogClose>Schließen</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
