import { useEffect, useRef } from "react";
import { layoutBackup, parseLayoutBackup, type LayoutItem } from "@/lib/dashboard-layout";
import { saveJsonFile } from "@/lib/save-json-file";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/** Keeps the arrangement of the overview in a file and brings it back; no contents, no account. */
export function LayoutBackup({
  layout,
  scope,
  onRestore,
  onMessage,
}: {
  layout: readonly LayoutItem[];
  /** The overview the file is read for; another one in the meantime discards it. */
  scope: string;
  onRestore: (layout: LayoutItem[]) => void;
  onMessage: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef<string | null>(scope);
  useEffect(() => {
    shown.current = scope;
    return () => {
      shown.current = null;
    };
  }, [scope]);

  const restore = async (file: File) => {
    try {
      const next = parseLayoutBackup(await file.text());
      if (shown.current === scope) onRestore(next);
    } catch (error) {
      if (shown.current === scope)
        onMessage(error instanceof Error ? error.message : "Datei konnte nicht gelesen werden.");
    }
  };
  return (
    <>
      <button
        type="button"
        className={BUTTON}
        onClick={() => saveJsonFile("alo-startseite.json", layoutBackup(layout))}
      >
        Layout sichern
      </button>
      <button type="button" className={BUTTON} onClick={() => input.current?.click()}>
        Layout laden
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        aria-label="Layout-Datei auswählen"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void restore(file);
        }}
      />
    </>
  );
}
