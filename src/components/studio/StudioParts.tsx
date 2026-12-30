import { useEffect, useState, type ReactNode } from "react";
import { Download, FilePlus2, Plus, Trash2, type LucideIcon } from "lucide-react";
import { download } from "@/lib/studio";

/** A place for files: to tap, to reach with the keyboard, or to drop something on. */
export function FilePick({
  label,
  hint,
  icon: Icon = FilePlus2,
  accept,
  multiple = false,
  disabled = false,
  onFiles,
}: {
  label: string;
  hint: string;
  icon?: LucideIcon;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length && !disabled) onFiles(files);
  };
  return (
    <label
      className="studio-drop"
      data-over={over || undefined}
      data-off={disabled || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(!disabled);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setOver(false);
        take(event.dataTransfer.files);
      }}
    >
      <Icon aria-hidden="true" />
      <strong>{label}</strong>
      <small>{hint}</small>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          take(event.target.files);
          // The same file can be chosen again.
          event.target.value = "";
        }}
      />
    </label>
  );
}

/** The form for something new. It steps back as soon as there is something to look at. */
export function NewEntry({
  label,
  open,
  onOpen,
  children,
}: {
  label: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="studio-new"
      open={open}
      onToggle={(event) => onOpen(event.currentTarget.open)}
    >
      <summary>
        <Plus aria-hidden="true" /> {label}
      </summary>
      <div>{children}</div>
    </details>
  );
}

export function DeleteButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label="Löschen" disabled={disabled} onClick={onClick}>
      <Trash2 aria-hidden="true" />
    </button>
  );
}

/** A saved file: a picture is shown, everything can be saved again. */
export function SavedFile({ file }: { file: File }) {
  const [address, setAddress] = useState("");
  const picture = /^image\/(png|jpeg|webp|gif)$/.test(file.type);
  useEffect(() => {
    if (!picture) return;
    const url = URL.createObjectURL(file);
    setAddress(url);
    return () => URL.revokeObjectURL(url);
  }, [file, picture]);
  return (
    <>
      {picture && address && <img className="studio-picture" src={address} alt={file.name} />}
      <button type="button" className="studio-file" onClick={() => download(file, file.name)}>
        <Download aria-hidden="true" /> <span>{file.name}</span>
      </button>
    </>
  );
}
