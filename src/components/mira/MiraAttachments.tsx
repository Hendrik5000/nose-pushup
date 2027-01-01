import { GlideMark } from "@/components/alo/CraftLight";
import { MiraVision } from "./MiraVision";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MiraDocumentWorkspace } from "@/components/mira/MiraDocumentWorkspace";
import { Camera, FilePlus2, Images, Paperclip, Plus, X } from "lucide-react";
import {
  checkMiraFile,
  checkMiraSelection,
  MIRA_FILE_ACCEPT,
  MIRA_GEMINI_FILE_ACCEPT,
  MIRA_IMAGE_ACCEPT,
  removeMiraAttachment,
  type LocalMiraAttachment,
} from "@/lib/mira-attachments";

type Props = {
  items: LocalMiraAttachment[];
  onChange: (items: LocalMiraAttachment[]) => void;
  onError: (error: string) => void;
  disabled: boolean;
  allowGoogleAttachments?: boolean;
  compact?: boolean;
  renderTools?: (close: () => void) => ReactNode;
};

export function MiraAttachmentPicker({
  items,
  onChange,
  onError,
  disabled,
  allowGoogleAttachments = false,
  compact = false,
  renderTools,
}: Props) {
  const [vision, setVision] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const unified = Boolean(renderTools);
  useEffect(() => {
    if (!unified) return;
    const dismissOutside = (event: PointerEvent) => {
      const current = menu.current;
      if (current?.open && !event.composedPath().includes(current)) {
        current.open = false;
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [unified]);
  const closeMenu = () => {
    menu.current?.removeAttribute("open");
    menu.current?.querySelector("summary")?.focus({ preventScroll: true });
  };
  const choose = (list: FileList | File[] | null) => {
    if (!list?.length || disabled) return;
    const added = Array.from(list).map((file) => ({ id: crypto.randomUUID(), file }));
    try {
      if (
        !allowGoogleAttachments &&
        added.some(({ file }) => {
          const mime = checkMiraFile(file);
          return mime.startsWith("image/") || mime === "application/pdf";
        })
      ) {
        throw new Error(
          "Bilder und PDFs können nur mit aktiviertem Google Gemini gesendet werden.",
        );
      }
      checkMiraSelection([...items, ...added].map((item) => item.file));
      onChange([...items, ...added]);
      if (renderTools) closeMenu();
      else menu.current?.removeAttribute("open");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Dateien konnten nicht ausgewählt werden.");
    }
  };
  const chosen = useRef(choose);
  chosen.current = choose;
  // React writes name and type of an input on every pass, and the page's :has() rules answer
  // each of those writes with a full style pass. Kept as one element, typing leaves them alone.
  const inputs = useMemo(
    () => (
      <>
        <input
          ref={camera}
          type="file"
          accept={MIRA_IMAGE_ACCEPT}
          capture="environment"
          className="hidden"
          aria-label="Kamera-Foto auswählen"
          disabled={disabled || !allowGoogleAttachments}
          onChange={(event) => {
            chosen.current(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        <input
          ref={photos}
          type="file"
          accept={MIRA_IMAGE_ACCEPT}
          multiple
          className="hidden"
          aria-label="Fotos aus der Mediathek auswählen"
          disabled={disabled || !allowGoogleAttachments}
          onChange={(event) => {
            chosen.current(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        <input
          ref={files}
          type="file"
          accept={allowGoogleAttachments ? MIRA_GEMINI_FILE_ACCEPT : MIRA_FILE_ACCEPT}
          multiple
          className="hidden"
          aria-label="Dateien vom Gerät auswählen"
          disabled={disabled}
          onChange={(event) => {
            chosen.current(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
      </>
    ),
    [allowGoogleAttachments, disabled],
  );
  return (
    <>
      {inputs}
      {vision && !disabled && (
        <MiraVision
          canAttach={allowGoogleAttachments}
          close={() => setVision(false)}
          attach={(file) => chosen.current([file])}
        />
      )}
      <details
        ref={menu}
        className={`mira-attachment-picker ${compact ? "alo-mira-attachment-picker" : ""} ${renderTools ? "alo-mira-unified-picker" : ""}`}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            if (!menu.current?.open) return;
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
          }
        }}
      >
        <summary
          aria-label={renderTools ? "Anhänge und Werkzeuge öffnen" : "Foto oder Datei hinzufügen"}
          aria-disabled={disabled}
          onClick={(event) => {
            if (disabled) event.preventDefault();
          }}
        >
          {renderTools ? (
            <Plus aria-hidden="true" className="alo-mira-attachment-icon" />
          ) : (
            <Paperclip aria-hidden="true" className="alo-mira-attachment-icon" />
          )}
        </summary>
        <div
          className="mira-attachment-menu"
          role="group"
          aria-label={renderTools ? "Mira-Eingabeoptionen" : "Anhang auswählen"}
          data-glide=""
        >
          <GlideMark />
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              closeMenu();
              setVision(true);
            }}
          >
            <Camera aria-hidden="true" />
            Mira Vision
          </button>
          <button
            type="button"
            disabled={disabled || !allowGoogleAttachments}
            onClick={() => camera.current?.click()}
          >
            <Camera aria-hidden="true" />
            Foto aufnehmen
          </button>
          <button
            type="button"
            disabled={disabled || !allowGoogleAttachments}
            onClick={() => photos.current?.click()}
          >
            <Images aria-hidden="true" />
            Mediathek
          </button>
          <button type="button" disabled={disabled} onClick={() => files.current?.click()}>
            <FilePlus2 aria-hidden="true" />
            Dateien vom Gerät
          </button>
          {!allowGoogleAttachments && (
            <p className="px-3 pb-2 text-xs text-muted-foreground">
              Bilder und PDFs benötigen einen aktivierten Gemini-Key.
            </p>
          )}
          {renderTools?.(closeMenu)}
        </div>
      </details>
    </>
  );
}

export function MiraAttachmentPolicy() {
  return (
    <details className="mira-file-help text-[10px] text-muted-foreground">
      <summary>Anhänge bleiben lokal, bis du sendest · Dateilimits</summary>
      <p>
        Bis 4 Anhänge, zusammen 3 MB. Bilder/PDF je 1 MB; Text je 128 KB, zusammen 10.000 Zeichen.
        Bilder: Google Gemini erforderlich; PDF: Google Gemini erforderlich. OpenRouter erhält nur
        Text und Textdateien. Word/Excel bitte als PDF, TXT oder CSV exportieren.
      </p>
    </details>
  );
}

function LocalPreview({ item }: { item: LocalMiraAttachment }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!item.file.type.startsWith("image/")) return;
    const local = URL.createObjectURL(item.file);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [item]);
  return url ? (
    <img src={url} alt="Lokale Bildvorschau" loading="lazy" className="mira-attachment-image" />
  ) : (
    <FilePlus2 aria-hidden="true" />
  );
}

export function MiraAttachmentPreview({
  items,
  onChange,
  disabled,
  onPrompt,
  language,
}: Omit<Props, "onError" | "compact" | "allowGoogleAttachments" | "renderTools"> & {
  onPrompt?: (prompt: string) => void;
  language?: "de" | "en";
}) {
  if (!items.length) return null;
  return (
    <section className="mira-attachment-preview" aria-label="Lokale Anhänge vor dem Senden">
      <p>Noch nicht gesendet · nur auf diesem Gerät. Erst „Senden“ überträgt diese Anhänge.</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <LocalPreview item={item} />
            <span className="mira-attachment-name">
              <strong>{item.file.name}</strong>
              <small>
                {item.file.type || item.file.name.split(".").pop()?.toUpperCase()} ·{" "}
                {Math.ceil(item.file.size / 1024)} KB
              </small>
            </span>
            <button
              type="button"
              disabled={disabled}
              aria-label={`${item.file.name} entfernen`}
              onClick={() => onChange(removeMiraAttachment(items, item.id))}
            >
              <X aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <MiraDocumentWorkspace
        items={items}
        onChange={onChange}
        disabled={disabled}
        onPrompt={onPrompt}
        language={language}
      />
    </section>
  );
}
