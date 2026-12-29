import { VoiceLevel } from "./VoiceLevel";
import { useEffect, useRef, useState } from "react";
import { fileToData, getAloOwner, listAlo, putAlo, safeLink } from "@/lib/alo-store";
import { serializeQuickCaptureText } from "@/lib/quick-capture-export";
const CAPTURE_TEXT_LIMIT = 20_000;
const CAPTURE_TITLE_LIMIT = 200;

export function QuickCapture(props: { userId: string; onSaved?: () => void }) {
  // A different account must never inherit the previous account's unsaved capture.
  return <AccountQuickCapture key={props.userId} {...props} />;
}

function AccountQuickCapture({ userId, onSaved }: { userId: string; onSaved?: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const overTextLimit = text.length > CAPTURE_TEXT_LIMIT;
  const overTitleLimit = title.length > CAPTURE_TITLE_LIMIT;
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
  const mounted = useRef(false);
  const generation = useRef(0);
  const pending = useRef(false);
  const saving = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const collections = listAlo("collection", userId);
  const isCurrent = (token: number) =>
    mounted.current && token === generation.current && getAloOwner() === userId;

  const cleanup = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
      pending.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      recorder.current = null;
      cleanup();
    };
  }, []);
  const attach = async (file?: File) => {
    const token = generation.current;
    if (!file || pending.current || !isCurrent(token)) return;
    pending.current = true;
    setBusy(true);
    try {
      const data = await fileToData(file);
      if (isCurrent(token)) {
        setAttachment({ name: file.name, type: file.type, data });
        setStatus("");
      }
    } catch (e) {
      if (isCurrent(token)) setStatus(e instanceof Error ? e.message : "Datei nicht lesbar.");
    } finally {
      if (isCurrent(token)) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  const voice = async () => {
    const token = generation.current;
    if (!isCurrent(token)) return;
    if (recorder.current?.state === "recording") {
      recorder.current.stop();
      return;
    }
    if (pending.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("Audioaufnahme wird hier nicht unterstützt. Du kannst eine Audiodatei auswählen.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setStatus("Mikrofonfreigabe wird angefragt …");
    let requestedStream: MediaStream | null = null;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      requestedStream = media;
      if (!isCurrent(token)) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      const parts: Blob[] = [];
      let size = 0;
      let failed = false;
      const finish = () => {
        // Old callbacks may only release their own stream, never a newer request.
        media.getTracks().forEach((t) => t.stop());
        if (recorder.current !== rec) return false;
        cleanup();
        recorder.current = null;
        return true;
      };
      rec.ondataavailable = (event) => {
        if (!isCurrent(token) || failed) return;
        parts.push(event.data);
        size += event.data.size;
        if (size > 900000 && rec.state === "recording") rec.stop();
      };
      rec.onstop = () => {
        if (!finish() || !isCurrent(token)) return;
        pending.current = false;
        setBusy(false);
        setRecording(false);
        if (!failed) {
          const blob = new Blob(parts, { type: rec.mimeType });
          void attach(new File([blob], `Sprachnotiz-${Date.now()}.webm`, { type: rec.mimeType }));
        }
      };
      rec.onerror = () => {
        failed = true;
        if (!finish() || !isCurrent(token)) return;
        pending.current = false;
        setBusy(false);
        setRecording(false);
        setStatus("Aufnahme fehlgeschlagen.");
      };
      rec.start(500);
      setRecording(true);
      setBusy(false);
      setStatus("Aufnahme läuft, maximal 60 Sekunden. Stoppen zum Anhören.");
      timeout.current = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 60000);
    } catch {
      requestedStream?.getTracks().forEach((t) => t.stop());
      if (!isCurrent(token)) return;
      cleanup();
      pending.current = false;
      setBusy(false);
      setRecording(false);
      setStatus("Kein Mikrofonzugriff. Bitte Browserberechtigung prüfen.");
    }
  };
  const save = () => {
    if (!isCurrent(generation.current) || pending.current || saving.current) return;
    if (!title.trim() && !text.trim() && !url.trim() && !attachment) return;
    if (overTextLimit || overTitleLimit) {
      setStatus("Titel oder Text ist zu lang. Kürze ihn oder exportiere den Entwurf als TXT.");
      return;
    }
    if (url.trim() && !safeLink(url)) {
      setStatus("Bitte einen vollständigen http-/https-Link eingeben.");
      return;
    }
    try {
      saving.current = true;
      if (collection && !listAlo("collection", userId).some((item) => item.id === collection)) {
        setStatus("Diese Sammlung ist nicht mehr verfügbar. Wähle eine andere Sammlung.");
        return;
      }
      putAlo(
        "capture",
        {
          title: title.trim() || attachment?.name || "Unbenannt",
          text,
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
    } finally {
      saving.current = false;
    }
  };
  const exportText = () => {
    if (!isCurrent(generation.current) || pending.current) return;
    const content = serializeQuickCaptureText({ title, text, url }, true);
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
        <p className="text-xs font-semibold text-muted-foreground">
          <span
            className={`float-right normal-case tracking-normal tabular-nums ${overTextLimit ? "text-destructive" : ""}`}
          >
            {text.length.toLocaleString("de-DE")} / {CAPTURE_TEXT_LIMIT.toLocaleString("de-DE")}
          </span>
          Neue Notiz
        </p>
        <input
          aria-label="Ablage Titel"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={overTitleLimit || undefined}
          aria-describedby={overTitleLimit ? "capture-title-limit" : undefined}
          placeholder="Unbenannt"
          className="mt-3 w-full border-0 bg-transparent px-0 text-2xl font-bold text-foreground shadow-none outline-none placeholder:text-muted-foreground/40 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
        />
        {overTitleLimit && (
          <p id="capture-title-limit" className="mt-2 text-sm text-destructive">
            Titel: {(title.length - CAPTURE_TITLE_LIMIT).toLocaleString("de-DE")} über dem Limit.
            Kürze ihn oder exportiere den Entwurf als TXT.
          </p>
        )}
        <textarea
          aria-label="Ablage Text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          aria-invalid={overTextLimit || undefined}
          aria-describedby={overTextLimit ? "capture-text-limit" : undefined}
          placeholder="Notiz schreiben …"
          className="mt-2 w-full resize-y border-0 bg-transparent px-0 text-sm leading-relaxed text-foreground shadow-none outline-none placeholder:text-muted-foreground/40 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
        />
        {overTextLimit && (
          <p id="capture-text-limit" className="mt-2 text-sm text-destructive">
            {(text.length - CAPTURE_TEXT_LIMIT).toLocaleString("de-DE")} über dem Limit. Der
            vollständige Entwurf bleibt erhalten. Kürze ihn oder lade ihn als TXT herunter.
          </p>
        )}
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
        {recording && <VoiceLevel stream={stream} />}
        <button type="button" className="alo-btn" disabled={busy} onClick={() => void voice()}>
          {recording ? "Aufnahme stoppen" : "Sprachnotiz aufnehmen"}
        </button>
        <button
          type="button"
          className="alo-btn"
          disabled={busy || recording || !serializeQuickCaptureText({ title, text, url }, true)}
          onClick={exportText}
        >
          Entwurf als TXT herunterladen
        </button>
      </div>
      {attachment && (
        <div className="alo-card">
          <p>{attachment.name}</p>
          {attachment.type.startsWith("audio/") && (
            <RecordingPlayback key={attachment.name} src={attachment.data} />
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
          <button
            type="button"
            className="alo-btn"
            disabled={busy || recording}
            onClick={() => setAttachment(null)}
          >
            Anhang entfernen
          </button>
        </div>
      )}
      <button
        type="button"
        className="alo-btn-primary"
        disabled={
          busy ||
          recording ||
          overTextLimit ||
          overTitleLimit ||
          (!title.trim() && !text.trim() && !url.trim() && !attachment)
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

function RecordingPlayback({ src }: { src: string }) {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playback = useRef<MediaStream | null>(null);
  function release() {
    playback.current?.getTracks().forEach((track) => track.stop());
    playback.current = null;
  }
  useEffect(() => release, [src]);
  return (
    <>
      <audio
        controls
        src={src}
        className="w-full"
        onPlaying={(event) => {
          const element = event.currentTarget as HTMLAudioElement & {
            captureStream?: () => MediaStream;
          };
          if (!element.captureStream || playback.current) return;
          try {
            playback.current = element.captureStream();
            setPlaying(true);
          } catch {
            release();
          }
        }}
        onPause={() => {
          release();
          setPlaying(false);
        }}
        onTimeUpdate={({ currentTarget: audio }) =>
          setProgress(
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.currentTime / audio.duration
              : 0,
          )
        }
      />
      {playing && <VoiceLevel stream={playback} />}
      <progress max={1} value={progress} aria-label="Abspielposition" className="w-full" />
    </>
  );
}
