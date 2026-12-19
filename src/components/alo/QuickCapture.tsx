import { useEffect, useRef, useState } from "react";
import { fileToData, listAlo, putAlo, safeLink } from "@/lib/alo-store";
import { serializeQuickCaptureText } from "@/lib/quick-capture-export";
export function QuickCapture({ userId, onSaved }: { userId: string; onSaved?: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [area, setArea] = useState("all");
  const [collection, setCollection] = useState("");
  const [attachment, setAttachment] = useState<{ name: string; type: string; data: string } | null>(
    null,
  );
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collections = listAlo("collection", userId);
  const cleanup = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    if (timeout.current) clearTimeout(timeout.current);
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      cleanup();
    };
  }, []);
  const attach = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const data = await fileToData(file);
      if (mounted.current) {
        setAttachment({ name: file.name, type: file.type, data });
        setStatus("");
      }
    } catch (e) {
      if (mounted.current) setStatus(e instanceof Error ? e.message : "Datei nicht lesbar.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const voice = async () => {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("Audioaufnahme wird hier nicht unterstützt. Du kannst eine Audiodatei auswählen.");
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      const parts: Blob[] = [];
      let size = 0;
      rec.ondataavailable = (e) => {
        parts.push(e.data);
        size += e.data.size;
        if (size > 900000 && rec.state === "recording") rec.stop();
      };
      rec.onstop = () => {
        cleanup();
        if (mounted.current) {
          setRecording(false);
          const blob = new Blob(parts, { type: rec.mimeType });
          void attach(new File([blob], `Sprachnotiz-${Date.now()}.webm`, { type: rec.mimeType }));
        }
      };
      rec.onerror = () => {
        cleanup();
        if (mounted.current) {
          setRecording(false);
          setStatus("Aufnahme fehlgeschlagen.");
        }
      };
      rec.start(500);
      setRecording(true);
      setStatus("Aufnahme läuft, maximal 60 Sekunden. Stoppen zum Anhören.");
      timeout.current = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 60000);
    } catch {
      cleanup();
      setStatus("Kein Mikrofonzugriff. Bitte Browserberechtigung prüfen.");
    }
  };
  const save = () => {
    if (!title.trim() && !text.trim() && !url.trim() && !attachment) return;
    if (url.trim() && !safeLink(url)) {
      setStatus("Bitte einen vollständigen http-/https-Link eingeben.");
      return;
    }
    try {
      putAlo(
        "capture",
        {
          title: title.trim() || attachment?.name || "Schnellablage",
          text: text.trim(),
          url: url.trim(),
          area,
          collectionId: collection,
          source: "Schnellablage",
          ...(attachment ? { attachment } : {}),
        },
        undefined,
        userId,
      );
      setTitle("");
      setText("");
      setUrl("");
      setAttachment(null);
      setStatus("Schnellablage lokal gespeichert. Cloud nur bei aktivierter Synchronisierung.");
      onSaved?.();
    } catch {
      setStatus("Nicht gespeichert: Gerätespeicher voll oder gesperrt. Inhalt bleibt im Formular.");
    }
  };
  const exportText = () => {
    const content = serializeQuickCaptureText({ title, text, url });
    if (!content) return;
    const urlObject = URL.createObjectURL(
      new Blob([content], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = urlObject;
    link.download = "alo-schnellablage.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(urlObject), 0);
    setStatus("Textdatei lokal heruntergeladen.");
  };
  return (
    <div className="space-y-3">
      <div className="ws-sheet rounded-2xl border border-border/50 bg-card/40 p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          <span className="float-right normal-case tracking-normal tabular-nums">
            {text.length.toLocaleString("de-DE")} / 20.000
          </span>
          Neue Notiz
        </p>
        <input
          aria-label="Ablage Titel"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Unbenannt"
          className="mt-3 w-full border-0 bg-transparent px-0 text-2xl font-bold text-foreground shadow-none outline-none placeholder:text-muted-foreground/40 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
        />
        <textarea
          aria-label="Ablage Text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={20000}
          placeholder="Notiz schreiben …"
          className="mt-2 w-full resize-y border-0 bg-transparent px-0 text-sm leading-relaxed text-foreground shadow-none outline-none placeholder:text-muted-foreground/40 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
        />
        <p className="mt-3 border-t border-border/40 pt-3 text-xs text-muted-foreground">
          Privat für dein Konto. Keine automatische Übergabe an Mira oder Nexus.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">
          Link
          <input
            type="url"
            autoComplete="url"
            aria-label="Ablage Link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted-foreground">
            Bereich
            <select
              aria-label="Ablage Bereich"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            >
              <option value="all">Alo · Allgemein</option>
              <option value="nose">Training</option>
              <option value="mira">Mira</option>
              <option value="nexus">Nexus</option>
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Sammlung
            <select
              aria-label="Ablage Sammlung"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
            >
              <option value="">Ohne Sammlung</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {String(c.body.title)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="alo-btn cursor-pointer text-xs">
          Foto, Audio oder Datei <span className="ml-1 font-semibold">· max. 1 MB je Datei</span>
          <input
            aria-label="Datei zur Schnellablage"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,audio/*,application/pdf,text/plain"
            disabled={busy || recording}
            onChange={(e) => void attach(e.target.files?.[0])}
          />
        </label>
        <button type="button" className="alo-btn" disabled={busy} onClick={() => void voice()}>
          {recording ? "Aufnahme stoppen" : "Sprachnotiz aufnehmen"}
        </button>
        <button
          type="button"
          className="alo-btn"
          disabled={busy || recording || !serializeQuickCaptureText({ title, text, url })}
          onClick={exportText}
        >
          Entwurf als TXT herunterladen
        </button>
      </div>
      {attachment && (
        <div className="alo-card">
          <p>{attachment.name}</p>
          {attachment.type.startsWith("audio/") && (
            <audio controls src={attachment.data} className="w-full" />
          )}
          {attachment.type.startsWith("image/") && (
            <img
              loading="lazy"
              decoding="async"
              className="max-h-40 rounded-xl"
              src={attachment.data}
              alt={attachment.name}
            />
          )}
          <button className="alo-btn" onClick={() => setAttachment(null)}>
            Anhang entfernen
          </button>
        </div>
      )}
      <button
        type="button"
        className="alo-btn-primary"
        disabled={
          busy || recording || (!title.trim() && !text.trim() && !url.trim() && !attachment)
        }
        onClick={save}
      >
        In Schnellablage speichern
      </button>
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
    </div>
  );
}
