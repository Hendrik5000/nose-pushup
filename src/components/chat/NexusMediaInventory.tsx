import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, HardDrive, Trash2, X } from "lucide-react";
import {
  buildNexusMediaInventory,
  filterNexusMedia,
  formatNexusMediaBytes,
  type NexusMediaFilter,
  type NexusMediaSizeFilter,
  type NexusMediaMessage,
  type NexusMediaTarget,
} from "@/lib/nexus-media-inventory";

const filters = [
  ["all", "Alle"],
  ["sent", "Gesendet"],
  ["received", "Empfangen"],
] as const;

export function NexusMediaInventory({
  messages,
  owner,
  target,
  chatTitle,
  cloud,
  onClose,
  onOpenMessage,
  onDeleteMessage,
  deletingId,
  deletionBusy,
}: {
  messages: readonly NexusMediaMessage[];
  owner: string;
  target: NexusMediaTarget;
  chatTitle: string;
  cloud: boolean;
  onClose: () => void;
  onOpenMessage: (id: string) => void;
  onDeleteMessage: (id: string) => void;
  deletingId: string | null;
  deletionBusy: boolean;
}) {
  const [filter, setFilter] = useState<NexusMediaFilter>("all");
  const [query, setQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState<NexusMediaSizeFilter>("all");
  const searchRef = useRef<HTMLInputElement>(null);
  const filtersActive = filter !== "all" || sizeFilter !== "all" || query.trim() !== "";
  function resetFilters() {
    setFilter("all");
    setSizeFilter("all");
    setQuery("");
    searchRef.current?.focus();
  }
  const inventory = useMemo(
    () => buildNexusMediaInventory(messages, owner, target),
    [messages, owner, target],
  );
  const visible = useMemo(
    () => filterNexusMedia(inventory.entries, filter, query, sizeFilter),
    [inventory, filter, query, sizeFilter],
  );
  return (
    <section
      id="nexus-media-inventory"
      aria-label="Nexus Cleaner"
      className="relative max-h-[45dvh] shrink-0 overflow-y-auto border-b border-border bg-background px-3 py-2 text-sm"
    >
      <header className="flex min-w-0 items-center gap-2">
        <HardDrive size={19} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Nexus Cleaner</h2>
          <p className="truncate text-xs text-muted-foreground">Nur dieser Chat: {chatTitle}</p>
        </div>
        <button
          type="button"
          className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          aria-label="Speicherübersicht schließen"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="my-2 rounded-xl border border-border p-3">
        <div className="text-lg font-semibold tabular-nums">
          {inventory.knownBytes === null
            ? "Nicht berechenbar"
            : inventory.distinctFiles > 0 && inventory.unknownFiles === inventory.distinctFiles
              ? "Größe unbekannt"
              : formatNexusMediaBytes(inventory.knownBytes)}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {inventory.unknownFiles > 0 &&
            inventory.knownBytes !== null &&
            inventory.unknownFiles < inventory.distinctFiles &&
            "Bekannte Größe · "}
          {inventory.distinctFiles} verschiedene Dateien · {inventory.entries.length}{" "}
          Nachrichtenanhänge
          {inventory.unknownFiles > 0 ? ` · ${inventory.unknownFiles} Größe unbekannt` : ""}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {cloud
            ? "Nur die aktuell geladenen Nachrichten (höchstens 200 aus der Cloud)."
            : "Nur die geladenen Nachrichten auf diesem Gerät."}{" "}
          Die Größen sind Metadaten, kein gemessener Gerätespeicher. Doppelte Dateiverweise werden
          in der Summe einmal gezählt. Wechsle den Chat über die Chatliste.
        </p>
      </div>
      <div role="group" aria-label="Anhänge filtern" className="flex gap-1 overflow-x-auto">
        {filters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className="min-h-11 shrink-0 rounded-full border border-border px-3 text-xs aria-pressed:bg-secondary aria-pressed:text-foreground"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_auto]">
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          maxLength={120}
          placeholder="Dateinamen suchen"
          aria-label="Dateinamen suchen"
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        />
        <select
          aria-label="Dateigröße filtern"
          value={sizeFilter}
          onChange={(event) => {
            const next = event.target.value;
            if (next === "all" || next === "large" || next === "unknown") setSizeFilter(next);
          }}
          className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <option value="all">Alle Größen</option>
          <option value="large">Ab 1 MiB</option>
          <option value="unknown">Größe unbekannt</option>
        </select>
      </div>
      <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
        <p role="status" className="min-w-0 text-xs text-muted-foreground tabular-nums">
          {visible.length} Treffer · größte zuerst
        </p>
        {filtersActive && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-11 shrink-0 rounded-lg px-2 text-xs text-foreground underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Filter zurücksetzen
          </button>
        )}
      </div>
      {!visible.length ? (
        <p className="py-3 text-xs text-muted-foreground">
          {inventory.entries.length
            ? "Keine Anhänge passen zu den aktuellen Filtern."
            : "In den geladenen Nachrichten sind keine Anhänge."}
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {visible.map((entry) => (
            <li key={entry.id} className="flex items-center gap-1">
              <button
                type="button"
                className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => onOpenMessage(entry.id)}
                aria-label={`Zur Nachricht mit ${entry.name}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-all font-medium">{entry.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {entry.kind} · {entry.own ? "Gesendet" : "Empfangen"}
                    {entry.references > 1 ? ` · ${entry.references} Verweise` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {formatNexusMediaBytes(entry.bytes)}
                </span>
                <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
              </button>
              {entry.own && (
                <button
                  type="button"
                  disabled={deletionBusy}
                  aria-label={`Eigene Nachricht mit ${entry.name} löschen`}
                  title="Eigene Nachricht löschen"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
                  onClick={() => onDeleteMessage(entry.id)}
                >
                  {deletingId === entry.id ? (
                    <span aria-hidden="true">…</span>
                  ) : (
                    <Trash2 size={17} aria-hidden="true" />
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Wähle einen Anhang, um zur Nachricht zu springen. Eigene Nachrichten inklusive Text kannst
        du über den Papierkorb nach Bestätigung löschen. Mehrfach verknüpfte Dateien können
        weiterhin belegt sein. Es wird hier nichts automatisch gelöscht.
      </p>
    </section>
  );
}
